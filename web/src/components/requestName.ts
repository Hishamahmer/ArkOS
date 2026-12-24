// A modal in the current WebView keeps keyboard focus and respects the active theme.
export function requestName(title:string,initial=""):Promise<string|null>{
  return new Promise(resolve=>{
    const popup=document.createElement("dialog");
    const form=document.createElement("form"),heading=document.createElement("h2");
    const entry=document.createElement("input"),actions=document.createElement("div");
    const cancel=document.createElement("button"),submit=document.createElement("button");
    const label=title.replace(/:$/,"");
    popup.className="desk-name-dialog";popup.setAttribute("aria-label",label);
    heading.textContent=label;entry.className="studio-input";entry.value=initial;
    entry.setAttribute("aria-label",label);entry.maxLength=200;entry.required=true;
    cancel.type="button";cancel.textContent="Cancel";cancel.className="studio-btn studio-btn-outline";
    submit.type="submit";submit.textContent=label.startsWith("Rename")?"Rename":"Create";submit.className="studio-btn studio-btn-primary";
    actions.append(cancel,submit);form.append(heading,entry,actions);popup.append(form);
    let result:string|null=null;
    entry.oninput=()=>{submit.disabled=!entry.value.trim();};
    cancel.onclick=()=>popup.close();
    form.onsubmit=e=>{e.preventDefault();if(entry.value.trim()){result=entry.value.trim();popup.close();}};
    popup.onclose=()=>{popup.remove();resolve(result);};
    document.body.append(popup);popup.showModal();entry.select();
  });
}

/** A yes-or-no question in the app's own look. Escape and the first button mean no. */
export function askFirst(title:string,detail:string,yes:string,no:string):Promise<boolean>{
  return new Promise(resolve=>{
    const popup=document.createElement("dialog"),form=document.createElement("form");
    const heading=document.createElement("h2"),text=document.createElement("p"),actions=document.createElement("div");
    const stay=document.createElement("button"),go=document.createElement("button");
    popup.className="desk-name-dialog";popup.setAttribute("aria-label",title);
    heading.textContent=title;text.textContent=detail;
    stay.type="button";stay.textContent=no;stay.className="studio-btn studio-btn-primary";stay.autofocus=true;
    go.type="submit";go.textContent=yes;go.className="studio-btn studio-btn-outline";
    actions.append(go,stay);form.append(heading,text,actions);popup.append(form);
    let sure=false;
    stay.onclick=()=>popup.close();
    form.onsubmit=e=>{e.preventDefault();sure=true;popup.close();};
    popup.onclose=()=>{popup.remove();resolve(sure);};
    document.body.append(popup);popup.showModal();
  });
}
