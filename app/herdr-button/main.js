// A button that opens the Cletus Orchestration app, or brings it to the front. It runs nothing else and uses no network.
import { View, div, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { checking, exec, home, nextCommand, notify, readTextFile, theme } from "herdr";

// The app notes where it is each time it opens.
async function open() {
  let exe;
  try { exe = JSON.parse(await readTextFile(`${home()}/.cache/herdr-orchestration/autopilot-app.json`)).exe; } catch { /* never opened */ }
  if (typeof exe !== "string" || !exe) {
    return notify({ title: "Cletus Orchestration was not found", body: "Install the app and open it once. After that, this button can find it.", level: "warning" });
  }
  // Each system's own launcher starts it apart from Herdr, so closing Herdr does not close it.
  const bundle = /^(.*?\.app)\//.exec(exe)?.[1];
  try {
    if (/^[A-Za-z]:\\/.test(exe)) await exec("cmd.exe", ["/d", "/c", "start", "", exe]); // not through Explorer, which may not bring it to the front
    else if (bundle) await exec("open", [bundle]);
    else await exec("setsid", ["-f", exe]);
  } catch (e) { notify({ title: "Cletus Orchestration could not be opened", body: String(e?.message ?? e).slice(0, 200), level: "error" }); }
}

export default class Cletus extends View {
  init(_props, cx) {
    this.width = 200;
    if (checking()) return;
    cx.spawn(async () => { for (;;) if (await nextCommand() === "open") await open(); });
  }

  render(_cx) {
    const t = theme();
    const narrow = this.width < 120; // the sidebar can fold to a rail
    return h_flex().id("root").size_full().px(6).items_center()
      .on_size_change((size, cx) => { this.width = size.width; cx.notify(); })
      .child(h_flex().id("open").flex_1().h(28).px(8).gap(8).items_center().rounded(6).cursor_pointer()
        .when(narrow, (el) => el.px(0).justify_center())
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => cx.spawn(open))
        .child(image("mods/cletus/pug.svg").w(18).h(18))
        .when(!narrow, (el) => el.child(div().text_size(13).text_color(t.muted).truncate().child("Cletus Orchestration"))));
  }
}
