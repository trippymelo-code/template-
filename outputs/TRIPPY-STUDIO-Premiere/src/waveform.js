// 0.2.11: Wellenform und Pegel eines Sounds – Spitze, Lautheit (RMS), übersteuerte Stellen.
// Pegel in dBFS: 0 dBFS = Vollaussteuerung (Begrenzer). Alles darüber verzerrt.

const CLIP = 0.999; // ab hier gilt ein Sample als am Anschlag
const db = x => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const fromDb = d => Math.pow(10, d / 20);

// channels: Float32Array je Kanal (Web Audio). columns: Balken der Darstellung.
function analyze(channels, sampleRate, columns = 240) {
  const length = channels.length ? channels[0].length : 0;
  const per = Math.max(1, Math.ceil(length / columns));
  const peaks = [], rmsCols = [];
  let peak = 0, sum = 0, clipped = 0, count = 0;
  for (let start = 0; start < length; start += per) {
    const end = Math.min(length, start + per);
    let colPeak = 0, colSum = 0;
    for (let i = start; i < end; i++) {
      let v = 0;
      for (const ch of channels) { const a = Math.abs(ch[i]); if (a > v) v = a; }
      if (v > colPeak) colPeak = v;
      if (v >= CLIP) clipped++;
      colSum += v * v;
    }
    peaks.push(colPeak);
    rmsCols.push(Math.sqrt(colSum / (end - start)));
    if (colPeak > peak) peak = colPeak;
    sum += colSum;
    count += end - start;
  }
  return {
    duration: sampleRate > 0 ? length / sampleRate : 0,
    peaks, rmsCols,
    peak, peakDb: db(peak),
    rms: count ? Math.sqrt(sum / count) : 0,
    rmsDb: count ? db(Math.sqrt(sum / count)) : -Infinity,
    clippedShare: count ? clipped / count : 0
  };
}

// Vorschlag: Lautheit etwa auf -20 dBFS RMS, Spitze nie über -1 dBFS.
function suggestGain(stats) {
  if (!(stats.peak > 0)) return 0;
  const byLoudness = -20 - stats.rmsDb;
  const byPeak = -1 - stats.peakDb;
  const g = Math.min(byLoudness, byPeak);
  return Math.max(-48, Math.min(6, Math.round(g * 2) / 2));
}

// Zustand nach Anwenden der Lautstärke: ok, laut (Spitze über -6 dBFS) oder zu laut / übersteuert.
function verdict(stats, gainDb) {
  const peakAfter = stats.peakDb + gainDb;
  const loudAfter = stats.rmsDb + gainDb;
  let level = "ok";
  if (peakAfter > -1 || loudAfter > -10) level = "laut";
  if (peakAfter >= -0.1 || loudAfter > -6 || (stats.clippedShare > 0.001 && gainDb > -3)) level = "zu laut";
  return { peakAfter, loudAfter, level, clippedInFile: stats.clippedShare > 0.001 };
}

const fmt = d => (isFinite(d) ? (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toFixed(1).replace(".", ",") : "−∞");

function describe(stats, gainDb) {
  const v = verdict(stats, gainDb);
  const parts = ["Spitze " + fmt(v.peakAfter) + " dBFS", "Lautheit " + fmt(v.loudAfter) + " dBFS"];
  if (v.clippedInFile) parts.push((stats.clippedShare * 100).toFixed(1).replace(".", ",") + " % der Datei am Anschlag");
  const label = v.level === "zu laut" ? "⚠ Zu laut / übersteuert" : v.level === "laut" ? "Laut" : "Pegel ok";
  return { text: label + " · " + parts.join(" · "), level: v.level };
}

// Square-root amplitude keeps quieter passages legible. Thresholds use the
// same mapping, while the displayed measurements always use original samples.
function draw(canvas,stats,gainDb){
  const ctx=canvas.getContext?.("2d");
  if(!ctx)return false;
  const w=canvas.width,h=canvas.height,mid=h/2,scale=mid*.89,g=fromDb(gainDb);
  ctx.fillStyle="#101116";ctx.fillRect(0,0,w,h);
  const amplitude=v=>Math.sqrt(Math.min(1,v))*scale;
  const line=(y,c)=>{ctx.fillStyle=c;ctx.fillRect(0,y,w,1);};
  line(mid,"#56505a");
  for(const sign of [-1,1]){
    line(mid+sign*scale,"#773b40");
    line(mid+sign*amplitude(fromDb(-6)),"#34283d");
  }
  const count=Math.max(1,Math.min(stats.peaks.length,Math.floor((canvas.clientWidth||w)/3)));
  const step=w/count;
  for(let i=0;i<count;i++){
    const start=Math.floor(i*stats.peaks.length/count),end=Math.floor((i+1)*stats.peaks.length/count);
    let p=0,r=0;
    for(let j=start;j<end;j++){p=Math.max(p,stats.peaks[j]);r=Math.max(r,stats.rmsCols[j]);}
    p*=g;r*=g;
    const bar=(height,color)=>{
      ctx.fillStyle=color;
      ctx.fillRect((i+.12)*step,mid-height,step*.76,2*height);
    };
    bar(Math.max(1,amplitude(p)),p>=CLIP?"#ff3b3b":db(p)>-6?"#ffd378":"#ae47db");
    bar(amplitude(r),p>=CLIP?"#ff8585":"#f193ff");
  }
  return true;
}

module.exports = { analyze, suggestGain, verdict, describe, draw, db, fromDb, CLIP };
