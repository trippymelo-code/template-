const { layout, weights } = require("./model");
const { textBox } = require("./artwork");
const { hookStyle, brandStyle } = require("./timeline");
const demo = { w: 1920, h: 1080, fps: 60, start: 0, end: 1 };
function preview(s, src, cam) {
  const screen = document.getElementById("screen"),
    g = layout(s, src || demo, cam);
  screen.innerHTML = "";
  screen.style.height = (117 * g.H / g.W) + "px";
  function box(label, x, y, w, h, color, style = {}) {
    const el = document.createElement("div");
    el.className = "layer";
    el.textContent = label;
    Object.assign(
      el.style,
      {
        left: (x - w / 2) * 100 + "%",
        top: (y - h / 2) * 100 + "%",
        width: w * 100 + "%",
        height: h * 100 + "%",
        backgroundColor: color,
      },
      style,
    );
    screen.appendChild(el);
    return el;
  }
  const col = {
    Aus: "#000000",
    Schwarz: "#000000",
    Violett: "#8B5CF6",
    Farbe: s.bgColor,
    "Gameplay Blur": "#4d4865",
  }[s.bg];
  screen.style.backgroundColor = "#000000";
  const blurred=s.bg==="Gameplay Blur";
  box("", 0.5, 0.5, blurred?g.back.w/g.W:1, blurred?g.back.h/g.H:1, col, {
    backgroundImage:blurred?"repeating-linear-gradient(45deg, transparent 0 8%, #645d7b 8% 12%)":"none",
    opacity: String((s.opacity * s.brightness) / 10000),
  });
  if (blurred && s.bgTintAmount) box("",0.5,0.5,1,1,s.bgTint,{opacity:String(s.bgTintAmount/100)});
  box(
    "Gameplay",
    g.game.x,
    g.game.y,
    g.game.w / g.W,
    g.game.h / g.H,
    "#264346",
  );
  if (g.face) {
    const facecam=box(
      "Facecam",
      g.face.x,
      g.face.y,
      g.face.w / g.W,
      g.face.h / g.H,
      "#493c61",
      {
        border: s.border
          ? Math.max(1, (s.border * 117) / 1080) + "px solid " + s.borderColor
          : "none",
      },
    );
    facecam.classList.add("facecam-drag");
    facecam.title="Facecam mit der Maus verschieben";
  }
  const hint = document.getElementById("titleSafe");
  if (hint) hint.textContent = "";
  if (s.title) {
    const style = hookStyle(s, g.W), m = textBox(style), k = 117 / g.W;
    if (hint) {
      // Gleiche Grenzen wie der gestrichelte Rahmen unten.
      const fits = Math.abs(s.titleX/100 - .455) + m.w/(2*g.W) <= .395 &&
                   Math.abs(s.titleY/100 - .46) + m.h/(2*g.H) <= .39;
      hint.textContent = fits ? "Im sicheren Bereich" : "Außerhalb der Safe Zone · Größe oder Position anpassen";
      hint.classList.toggle("outside", !fits);
    }
    box(
      // 0.1.28: Vorschau zeigt den automatischen Zeilenumbruch wie die Grafik.
      m.lines ? m.lines.join("\n") : s.upper ? s.text.toUpperCase() : s.text,
      s.titleX / 100,
      s.titleY / 100,
      m.w / g.W,
      m.h / g.H,
      s.plate ? s.plateColor : "transparent",
      {
        color: s.ink,
        fontFamily: s.font === "TRIPPY Standard" ? "inherit" : '"' + s.font + '", Arial, sans-serif',
        fontWeight: String(weights[s.weight] || 400),
        whiteSpace: "pre",
        textAlign: "center",
        lineHeight: "1.05",
        fontStyle: s.italic ? "italic" : "normal",
        letterSpacing: style.spacing * k + "px",
        borderRadius: s.plate ? style.radius * k + "px" : "0",
        WebkitTextStroke: style.stroke ? Math.max(0.3, style.stroke * k) + "px " + s.strokeColor : "0",
        textShadow: style.shadow ? style.shadow.x * k + "px " + style.shadow.y * k + "px " + style.shadow.blur * k + "px " + s.shadowColor : "none",
        fontSize: Math.max(4, m.px * k) + "px",
      },
    );
  }
  if (s.brand) {
    const logo = s.brandType === "PNG-Logo",
      m = logo
        ? { w: s.logoW, h: s.logoH }
        : textBox(brandStyle(s));
    box(
      logo ? "Logo" : s.handle,
      s.brandX / 100,
      s.brandY / 100,
      s.brandSize / 100,
      ((((s.brandSize / 100) * g.W) / g.H) * m.h) / m.w,
      "transparent",
      { opacity: String(s.brandOpacity / 100), fontSize: "6px", color:s.brandTextInk, fontFamily:s.brandTextFont, fontStyle:s.brandTextItalic?"italic":"normal", fontWeight:String(weights[s.brandTextWeight] || 400) },
    );
  }
  if(g.item){
    const it=g.item;
    const overlay=box("Items",it.x,it.y,it.w/g.W,it.h/g.H,"#384b55",{
      outline:Math.max(1,s.itemBorder*(s.itemScale??100)/100*117/g.W)+"px solid "+s.itemColor
    });
    overlay.classList.add("item-drag");overlay.title="Item-Box verschieben";
  }
  box("", 0.455, 0.46, 0.79, 0.78, "transparent", {
    border: "1px dashed #aa9ebc",
  });
  document.getElementById("geometry").textContent =
    g.W +
    " × " +
    g.H +
    "\n" +
    (s.fps === "Auto" ? (src ? src.fps.toFixed(2) : "Auto") : s.fps) +
    " fps" +
    (!src ? "\nQuelle angenommen: 16:9" : "");
}
module.exports = { preview };
