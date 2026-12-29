using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
var builder=WebApplication.CreateBuilder(args);
var app=builder.Build();
var store=new Store(Environment.GetEnvironmentVariable("MONITOR_DATA")??"data/events.json");
var secret=Environment.GetEnvironmentVariable("MONITOR_SECRET") is string s && s.Length>=32?Encoding.UTF8.GetBytes(s):RandomNumberGenerator.GetBytes(32);
app.UseDefaultFiles();app.UseStaticFiles();
app.MapGet("/api/events",()=>store.List());
app.MapPost("/api/webhook",async(HttpRequest req)=>{
 if(req.ContentLength>16384)return Results.StatusCode(413);
 using var ms=new MemoryStream();var buffer=new byte[4096];int n;
 while((n=await req.Body.ReadAsync(buffer))>0){if(ms.Length+n>16384)return Results.StatusCode(413);ms.Write(buffer,0,n);}
 var bytes=ms.ToArray();
 var stamp=req.Headers["X-Timestamp"].ToString();
 if(!long.TryParse(stamp,out var ts)||ts<DateTimeOffset.UtcNow.ToUnixTimeSeconds()-300||ts>DateTimeOffset.UtcNow.ToUnixTimeSeconds()+300)return Results.Json(new{error="Fecha de firma fuera de ventana."},statusCode:401);
 byte[] sig;
 try{sig=Convert.FromHexString(req.Headers["X-Signature"].ToString());}catch{return Results.Json(new{error="Firma inválida."},statusCode:401);}
 if(!CryptographicOperations.FixedTimeEquals(sig,Sign(stamp,bytes)))return Results.Json(new{error="Firma inválida."},statusCode:401);
 return Receive(bytes);
});
app.MapPost("/api/simulate",(Demo? demo)=>{
 if(demo is null || demo.Mode is not ("correcto" or "fallo" or "firma") || demo.Source is not ("Pedidos" or "Inventario" or "Facturación"))return Results.BadRequest(new{error="Selecciona un escenario válido."});
 var payload=new Payload("DEMO-"+Guid.NewGuid().ToString("N")[..12],demo.Source,demo.Mode=="fallo");
 var bytes=JsonSerializer.SerializeToUtf8Bytes(payload,new JsonSerializerOptions(JsonSerializerDefaults.Web));
 var stamp=DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString();
 var signature=demo.Mode=="firma"?new byte[32]:Sign(stamp,bytes);
 if(!CryptographicOperations.FixedTimeEquals(signature,Sign(stamp,bytes)))return Results.Json(new{error="La simulación rechazó la firma alterada."},statusCode:401);
 return Receive(bytes);
});
app.MapPost("/api/events/{id}/retry",(string id)=>store.Retry(id));
app.Run();
byte[] Sign(string ts,byte[] bytes)=>HMACSHA256.HashData(secret,Encoding.UTF8.GetBytes(ts+".").Concat(bytes).ToArray());
IResult Receive(byte[] bytes){
 Payload? p;try{p=JsonSerializer.Deserialize<Payload>(bytes,new JsonSerializerOptions(JsonSerializerDefaults.Web));}catch{return Results.BadRequest(new{error="JSON no válido."});}
 if(p is null||string.IsNullOrWhiteSpace(p.EventId)||p.EventId.Length>80||p.Source is not ("Pedidos" or "Inventario" or "Facturación"))return Results.BadRequest(new{error="Evento inválido."});
 return store.Receive(p,Convert.ToHexString(SHA256.HashData(bytes)));
}
record Demo(string? Mode,string? Source);
record Payload(string EventId,string Source,bool Fail);
record Log(string Action,DateTimeOffset Date);
record Event(string Id,string Source,string Hash,string Status,int Attempts,List<Log> History,DateTimeOffset Received);
class Store{
 readonly object gate=new();readonly string path;readonly JsonSerializerOptions options=new(JsonSerializerDefaults.Web){WriteIndented=true};List<Event> events;
 public Store(string path){this.path=Path.GetFullPath(path);events=File.Exists(this.path)?JsonSerializer.Deserialize<List<Event>>(File.ReadAllText(this.path),options)??throw new InvalidDataException():[];}
 public Event[] List(){lock(gate)return events.OrderByDescending(x=>x.Received).ToArray();}
 void Save(List<Event> next){Directory.CreateDirectory(Path.GetDirectoryName(path)!);string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{using(var fs=new FileStream(tmp,FileMode.CreateNew)){JsonSerializer.Serialize(fs,next,options);fs.Flush(true);}File.Move(tmp,path,true);events=next;}finally{if(File.Exists(tmp))File.Delete(tmp);}}
 static Log L(string action)=>new(action,DateTimeOffset.UtcNow);
 public IResult Receive(Payload p,string hash){lock(gate){
 var old=events.Find(x=>x.Id==p.EventId);
 if(old!=null)return old.Hash==hash?Results.Ok(new{duplicate=true,evt=old}):Results.Conflict(new{error="Identificador repetido con contenido diferente."});
 var e=new Event(p.EventId,p.Source,hash,p.Fail?"Fallido":"Procesado",1,[L("Recibido"),L("Firma validada"),L(p.Fail?"Error simulado de destino":"Procesamiento correcto")],DateTimeOffset.UtcNow);
 Save([..events,e]);return Results.Json(new{duplicate=false,evt=e},statusCode:201);
 }}
 public IResult Retry(string id){lock(gate){int i=events.FindIndex(x=>x.Id==id);if(i<0)return Results.NotFound(new{error="Evento no encontrado."});var old=events[i];if(old.Status!="Fallido")return Results.Conflict(new{error="Solo se reintentan eventos fallidos."});var e=old with{Status="Procesado",Attempts=old.Attempts+1,History=[..old.History,L("Reintento manual"),L("Procesamiento correcto")]};var next=new List<Event>(events);next[i]=e;Save(next);return Results.Ok(e);}}
}
