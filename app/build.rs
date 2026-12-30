// The app shows the same page as the skill's web viewer, so there is only one page to maintain.
fn main() {
    let page = "../.agents/skills/cletus-orchestration-efficient/scripts/view.html";
    println!("cargo:rerun-if-changed={page}");
    std::fs::create_dir_all("ui").expect("create ui folder");
    std::fs::copy(page, "ui/index.html").expect("copy the shared page");
    tauri_build::build()
}
