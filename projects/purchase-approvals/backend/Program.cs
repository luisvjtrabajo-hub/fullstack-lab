using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
var file = Path.GetFullPath(Environment.GetEnvironmentVariable("COMPRAS_DATA") ?? "data/solicitudes.json");
var store = new Store(file);
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/api/solicitudes", () => store.Read());
app.MapPost("/api/solicitudes", (Draft? draft) => store.Create(draft));
app.MapPost("/api/solicitudes/{id}/accion", (string id, ActionInput? input) => store.Change(id, input));
app.Run();

record Line(string Concepto, int Cantidad, long PrecioCentimos);
record Draft(string? Area, string? Motivo, List<Line?>? Lineas);
record ActionInput(string? Accion, string? Rol, string? Comentario);
record Event(string Accion, string Rol, string Comentario, DateTimeOffset Fecha);
record Request(string Id, string Area, string Motivo, List<Line> Lineas, string Estado, List<Event> Historial) {
    public long TotalCentimos => Lineas.Sum(l => l.Cantidad * l.PrecioCentimos);
}
class Store {
    readonly string path;
    readonly object gate = new();
    readonly JsonSerializerOptions json = new(JsonSerializerDefaults.Web){WriteIndented = true};
    List<Request> items;
    public Store(string path) {
        this.path = path;
        items = File.Exists(path) ? JsonSerializer.Deserialize<List<Request>>(File.ReadAllText(path), json) ?? throw new InvalidDataException() : Seed();
        if(!File.Exists(path)) Save(items);
    }
    void Save(List<Request> next) {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temp = path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            using(var fs = new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                JsonSerializer.Serialize(fs,next,json); fs.Flush(true);
            }
            File.Move(temp,path,true);
        } finally { if(File.Exists(temp)) File.Delete(temp); }
    }
    public Request[] Read() { lock(gate) return items.ToArray(); }
    static IResult Error(int code,string msg) => Results.Json(new { error=msg },statusCode:code);
    public IResult Create(Draft? d) {
        if(d is null || string.IsNullOrWhiteSpace(d.Area) || d.Area.Length>60 ||
            string.IsNullOrWhiteSpace(d.Motivo) || d.Motivo.Length>180 ||
            d.Lineas is null || d.Lineas.Count is <1 or >20 ||
            d.Lineas.Any(l => l is null || string.IsNullOrWhiteSpace(l.Concepto) || l.Concepto.Length>100 ||
                l.Cantidad is <1 or >10000 || l.PrecioCentimos is <1 or >100000000))
            return Error(400,"Revisa el área, motivo y las líneas: cantidades y precios positivos.");
        lock(gate) {
            var request=new Request("SC-"+Guid.NewGuid().ToString("N")[..8].ToUpperInvariant(),d.Area.Trim(),d.Motivo.Trim(),
                d.Lineas.Select(l=>l! with { Concepto=l!.Concepto.Trim() }).ToList(),"Borrador",
                [new("Creada","Solicitante","Solicitud registrada",DateTimeOffset.UtcNow)]);
            var next=new List<Request>(items){request};
            Save(next); items=next;
            return Results.Json(request,statusCode:201);
        }
    }
    public IResult Change(string id, ActionInput? a) {
        if(a is null || a.Accion is not ("enviar" or "aprobar" or "rechazar") || (a.Comentario?.Length ?? 0)>200)
            return Error(400,"Acción o comentario inválido.");
        var send=a.Accion=="enviar";
        if(a.Rol != (send ? "Solicitante" : "Aprobador")) return Error(403,"El rol seleccionado no tiene permiso.");
        if(a.Accion=="rechazar" && string.IsNullOrWhiteSpace(a.Comentario)) return Error(400,"Indica el motivo del rechazo.");
        lock(gate) {
            var i=items.FindIndex(r=>r.Id==id);
            if(i<0) return Error(404,"Solicitud no encontrada.");
            var r=items[i];
            if(r.Estado != (send?"Borrador":"Pendiente")) return Error(409,"La solicitud no admite esta transición.");
            var state=a.Accion switch {"enviar"=>"Pendiente","aprobar"=>"Aprobada",_=>"Rechazada"};
            var changed=r with {Estado=state,Historial=[..r.Historial,new(state,a.Rol,a.Comentario?.Trim()??"",DateTimeOffset.UtcNow)]};
            var next=new List<Request>(items); next[i]=changed; Save(next); items=next;
            return Results.Ok(changed);
        }
    }
    static List<Request> Seed() {
        var now=DateTimeOffset.UtcNow;
        Request R(string id,string area,string motivo,string state,List<Line> lines) {
            List<Event> log=[new("Creada","Solicitante","Solicitud registrada",now.AddDays(-3))];
            if(state!="Borrador") log.Add(new("Pendiente","Solicitante","Enviada a revisión",now.AddDays(-2)));
            if(state=="Aprobada") log.Add(new(state,"Aprobador","Dentro del presupuesto",now.AddDays(-1)));
            if(state=="Rechazada") log.Add(new(state,"Aprobador","Revisar cotización",now.AddDays(-1)));
            return new(id,area,motivo,lines,state,log);
        }
        return [
            R("SC-DEMO01","Operaciones","Reposición de material de empaque","Pendiente",[new("Cajas corrugadas",120,420),new("Cinta de embalaje",24,750)]),
            R("SC-DEMO02","Tecnología","Renovación de periféricos","Aprobada",[new("Teclado",10,8500)]),
            R("SC-DEMO03","Administración","Suministros de oficina","Borrador",[new("Resmas de papel",8,2450)]),
            R("SC-DEMO04","Logística","Equipos de etiquetado","Rechazada",[new("Impresora de etiquetas",2,58500)])
        ];
    }
}
