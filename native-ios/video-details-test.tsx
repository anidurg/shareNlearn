import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import {NativeVideoDetails} from "../src/components/NativeAuthCheckpoint";

export async function testVideoDetails() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const video = {id:"00000000-0000-4000-8000-000000000001",size:1024};
  const music = {id:"test-music",name:"Music"};
  const learning = {id:"test-learning",name:"Learning"};
  const options = {
    [music.id]:{categories:[{id:"songs",name:"Songs"}],folders:[{id:"lessons",name:"Lessons"}]},
    [learning.id]:{categories:[{id:"clips",name:"Clips"}],folders:[{id:"practice",name:"Practice"}]},
  };
  let rows = [music,learning];
  let fail = false;
  const load = async () => fail ? new Response(null,{status:503}) : Response.json({circles:rows,options});
  function Harness() {
    const [open,setOpen] = useState(true);
    return <><p data-testid="fixture-video">{video.id}</p>{open && <NativeVideoDetails video={video} onCancel={()=>setOpen(false)} loadCircles={load}/>}</>;
  }
  const wait = async (predicate:()=>unknown) => {
    for(let i=0;i<100;i++) {
      if(predicate()) return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    throw new Error("UI assertion timed out");
  };
  const select = () => host.querySelector("select")!;
  const button = (name:string) => [...host.querySelectorAll("button")].find(b=>b.textContent===name)!;
  const refresh = () => window.dispatchEvent(new Event("focus"));
  const choose = (id:string, index=0) => {
    const field = host.querySelectorAll("select")[index];
    field.value=id;
    field.dispatchEvent(new Event("change",{bubbles:true}));
  };
  try {
    root.render(<Harness/>);
    await wait(()=>select()?.options.length===3 && !select().disabled);
    choose(music.id);
    await wait(()=>host.querySelectorAll("select")[1].options.length===2);
    choose("songs",1);
    const title = host.querySelector("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(title,"Practice video");
    title.dispatchEvent(new Event("input",{bubbles:true}));
    await wait(()=>host.textContent?.includes("Details ready.") && button("Share video").disabled);
    choose("lessons",2);
    await wait(()=>host.querySelectorAll("select")[2].value==="lessons");
    choose(learning.id);
    await wait(()=>host.querySelectorAll("select")[1].value==="" && host.querySelectorAll("select")[2].value==="" && host.querySelectorAll("select")[1].options[1]?.value==="clips" && !host.textContent?.includes("Details ready."));
    choose(music.id);
    await wait(()=>host.querySelectorAll("select")[1].options[1]?.value==="songs");
    choose("songs",1);
    await wait(()=>host.textContent?.includes("Details ready."));
    rows=[learning];
    refresh();
    await wait(()=>select().options.length===2 && select().value==="" && !host.textContent?.includes("Details ready."));
    rows=[];
    refresh();
    await wait(()=>select().disabled && select().options.length===1 && host.textContent?.includes("No eligible test circles."));
    rows=[music,learning];
    refresh();
    await wait(()=>select().options.length===3 && !select().disabled);
    choose(music.id);
    await wait(()=>host.querySelectorAll("select")[1].options[1]?.value==="songs");
    choose("songs",1);
    await wait(()=>host.textContent?.includes("Details ready."));
    fail=true;
    refresh();
    await wait(()=>select().disabled && select().value==="" && host.textContent?.includes("Unable to load test circles.") && !host.textContent?.includes("Details ready."));
    if(!button("Share video").disabled) throw new Error();
    button("Cancel details").click();
    await wait(()=>!host.querySelector('[aria-label="Video details"]') && host.querySelector('[data-testid="fixture-video"]')?.textContent===video.id);
  } finally {
    root.unmount();
    host.remove();
  }
}
