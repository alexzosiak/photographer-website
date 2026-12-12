const {test}=require('node:test');
const assert=require('node:assert/strict');
const {load}=require('./helpers/load-ts.cjs');

function socketHarness({neverOpens=false}={}) {
 const commands=[];let controller;let closed=false;let closeCount=0;let buffer='';let greeting=false;
 const readable=new ReadableStream({
  start(value){controller=value;},
  pull(){if(!greeting){greeting=true;controller.enqueue(Buffer.from('220 smtp.test ESMTP\r\n'));}},
  cancel(){closed=true;},
 });
 const reply=(value)=>{if(!closed)controller.enqueue(Buffer.from(value+'\r\n'));};
 const writable=new WritableStream({write(chunk){
  buffer+=Buffer.from(chunk).toString();
  let pos;while((pos=buffer.indexOf('\r\n'))!==-1){const line=buffer.slice(0,pos);buffer=buffer.slice(pos+2);commands.push(line.split(' ')[0]);
   if(line.startsWith('EHLO'))reply('250-smtp.test\r\n250 AUTH PLAIN');
   else if(line.startsWith('AUTH PLAIN '))reply('235 2.7.0 Authenticated');
   else if(line==='QUIT'){reply('221 2.0.0 Goodbye');}
  }
 },close(){closed=true;}});
 const socket={readable,writable,opened:neverOpens?new Promise(()=>{}):Promise.resolve(),closed:new Promise(()=>{}),
  async close(){closeCount++;if(!closed){closed=true;controller.close();}},
 };
 const adapter=load('src/lib/platform/contact-transport.cloudflare.ts',{
  'cloudflare:sockets':{connect(address,options){
   assert.deepEqual(address,{hostname:'smtp.gmail.com',port:465});
   assert.deepEqual(options,{secureTransport:'on'});
   return socket;
  }},
 });
 return {...adapter,commands,closeCount:()=>closeCount};
}

test('Workers SMTP uses native validated TLS and the real Nodemailer authentication flow',async()=>{
 const h=socketHarness();const transport=h.createContactTransport({service:'gmail',auth:{user:'test@example.com',pass:'test-password'},connectionTimeout:1000,greetingTimeout:1000,socketTimeout:1000});
 try{assert.equal(await transport.verify(),true);assert.ok(h.commands.includes('EHLO'));assert.ok(h.commands.includes('AUTH'));assert.ok(!h.commands.includes('MAIL'));}
 finally{transport.close();}
});

test('Workers SMTP closes a native socket when its connection deadline expires',async()=>{
 const h=socketHarness({neverOpens:true});const transport=h.createContactTransport({service:'gmail',auth:{user:'test@example.com',pass:'test-password'},connectionTimeout:20});
 try{await assert.rejects(transport.verify(),/timed out/);assert.equal(h.closeCount(),1);assert.deepEqual(h.commands,[]);}
 finally{transport.close();}
});
