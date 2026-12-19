import test from "node:test";
import assert from "node:assert/strict";
import {conversationPrompt,selectConversation} from "../server/dist/providers/conversation.js";

test("a new chat sends just the brief and a continuing chat sends earlier turns once",()=>{
  const prompt="Latest task";
  assert.equal(conversationPrompt([],prompt),prompt);
  const rows=Array.from({length:30},(_,i)=>({
    role:i%2?"assistant":"user",content:i===0?"A".repeat(1900)+" anchor":"Turn "+i
  }));
  const context=selectConversation(rows,prompt);
  assert.deepEqual(context,{history:rows,total:30,compacted:false});
  const input=conversationPrompt(context.history,prompt);
  assert.equal(input.split(prompt).length,2);
  assert.ok(input.includes("anchor")&&input.endsWith(prompt));
  assert.ok(input.indexOf("Turn 10")<input.indexOf("Turn 29"));
});

test("only conversation text is sent across providers",()=>{
  const rows=[
    {role:"user",content:"Start"},
    {role:"tool",content:"internal"},
    {role:"system",content:"internal"},
    {role:"assistant",content:"error",token_usage_json:'{"provider":"error"}'},
    {role:"assistant",content:"Stopped."},
    {role:"assistant",content:"   "},
    {role:"assistant",content:"Answer",reasoning:"hidden",token_usage_json:'{"session":"hidden"}'}
  ];
  assert.deepEqual(selectConversation(rows,"Next").history,[
    {role:"user",content:"Start"},{role:"assistant",content:"Answer"}
  ]);
});

test("a switched account receives visible progress but no failure diagnostics",()=>{
  const rows=[
    {role:"user",content:"Next scene"},
    {role:"assistant",content:"Done\nCLI DIAGNOSTIC",reasoning:"hidden",
      token_usage_json:JSON.stringify({state:"failed",provider:"error",progressLength:4})},
    {role:"assistant",content:"Stopped by you",token_usage_json:'{"state":"stopped","progressLength":0}'},
  ];
  assert.deepEqual(selectConversation(rows,"Continue").history,[
    {role:"user",content:"Next scene"},{role:"assistant",content:"Done"}
  ]);
});

test("attachment paths stay relative to the current workspace or production",()=>{
  const row={role:"user",content:"Brief",attachments_json:JSON.stringify([
    {path:"uploads/swatch.png",productionPath:"inputs/copy.png"},
    {path:"uploads/swatch.png"},{path:"uploads/../private"},{path:"uploads/.."},
    {path:"C:/private"},{productionPath:"inputs/..\\private"},null
  ])};
  const plain=selectConversation([row],"Next").history[0].content;
  assert.equal(plain.split("swatch.png").length,2);
  assert.doesNotMatch(plain,/private|inputs|\.\./);
  const project=selectConversation([row],"Next",true).history[0].content;
  assert.match(project,/inputs\/copy.png/);
  assert.doesNotMatch(project,/private|uploads/);
});

test("long chats retain the brief, relevant earlier decisions and recent turns without editing stored messages",()=>{
  const rows=Array.from({length:48},(_,i)=>({
    role:i%2?"assistant":"user",content:"Turn "+i+" "+"x".repeat(6000)
  }));
  rows[0].content="Original brief";
  rows[4].content="Approved palette for sunflowers";
  rows.at(-1).content+=" Last word";
  const saved=JSON.stringify(rows);
  const context=selectConversation(rows,"What palette for sunflowers?");
  const text=conversationPrompt(context.history,"What palette for sunflowers?");
  assert.equal(context.total,48);
  assert.ok(context.compacted&&context.history.length<48);
  assert.match(text,/selected excerpts.*Original brief.*Approved palette.*Last word/s);
  assert.ok(text.length<97000);
  assert.equal(JSON.stringify(rows),saved);
});
