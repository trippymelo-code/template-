const {nativeRequire, path} = require("./bridge");
function desktop() {
  // CEP liefert unter Windows auch file:///C:/... als URI.
  const cep=window.__adobe_cep__;
  if(cep && cep.getSystemPath) {
    try {
      const raw=cep.getSystemPath("desktop");
      const dir=/^file:/i.test(raw)?decodeURIComponent(raw.replace(/^file:\/\/\/?/i,"")):raw;
      if(dir && path.isAbsolute(dir)) return dir;
    } catch(_) {}
  }
  return path.join(nativeRequire("os").homedir(),"Desktop");
}
function studio(...parts) {
  return path.join(desktop(),"TRIPPY STUDIO - Lokale Daten","01 Studio",...parts);
}
function library(name,key) {
  const saved = localStorage.getItem(key);
  const target = studio(name);
  if (!saved) return target;
  const normalize = s => s.replace(/\\/g,"/").replace(/\/+$/,"").toLowerCase();
  if (normalize(saved)!==normalize(path.join(path.dirname(studio()),name))) return saved;
  localStorage.setItem(key,target);
  return target;
}
function media(project) {
  // Document ID bleibt auch beim ersten Speichern erhalten.
  const id = String(project.id);
  let hash = 2166136261;
  for (let i=0;i<id.length;i++) hash=Math.imul(hash^id.charCodeAt(i),16777619);
  return studio("Short-Medien","Projekt-"+(hash>>>0).toString(16));
}
module.exports = {studio,library,media};
