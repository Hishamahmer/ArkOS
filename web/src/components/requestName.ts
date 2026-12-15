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
