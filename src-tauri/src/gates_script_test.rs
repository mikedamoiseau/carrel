//! Guards on `scripts/gates.sh`, the script that runs CI's gates locally and
//! that the pre-push hook calls.
//!
//! Two things can go wrong with it without anything failing, and each has a
//! test here:
//!
//! * Its commands drift from `.github/workflows/ci.yml`, so a gate that is
//!   green locally is no longer the gate CI runs.
//! * Its path-to-gate mapping loses a row, so a push stops running a gate its
//!   diff can affect. The gate is simply skipped, which is why the mapping is
//!   pinned path by path rather than trusted.

#[cfg(test)]
mod tests {
    const GATES_SH: &str = include_str!("../../scripts/gates.sh");
    const CI_YML: &str = include_str!("../../.github/workflows/ci.yml");

    /// The `name|directory|command` rows of the script's `GATES` table.
    fn gate_table() -> Vec<(&'static str, &'static str, &'static str)> {
        let (_, after) = GATES_SH
            .split_once("GATES='")
            .expect("gates.sh must define its GATES table");
        let (table, _) = after.split_once('\'').expect("GATES table must be closed");
        table
            .lines()
            .map(str::trim)
            .filter(|row| !row.is_empty())
            .map(|row| {
                let mut fields = row.splitn(3, '|');
                (
                    fields.next().expect("gate name"),
                    fields.next().expect("gate directory"),
                    fields.next().expect("gate command"),
                )
            })
            .collect()
    }

    /// CLAUDE.md documents ten gates. A gate added to CI needs a row in the
    /// script, a row in that table, and a path rule that selects it.
    #[test]
    fn the_script_knows_ten_gates() {
        assert_eq!(gate_table().len(), 10);
    }

    /// `cargo test` inside `src-tauri/` and `cargo test` at the workspace root
    /// compile different test binaries, so the directory is part of the gate.
    #[test]
    fn every_gate_is_a_command_ci_runs_from_the_same_directory() {
        let ci: Vec<&str> = CI_YML.lines().map(str::trim).collect();
        for (name, dir, cmd) in gate_table() {
            let step = format!("run: {cmd}");
            let found: Vec<usize> = (0..ci.len()).filter(|&i| ci[i] == step).collect();
            assert!(
                !found.is_empty(),
                "gate `{name}` runs `{cmd}`, which no step of ci.yml runs. \
                 Change both together."
            );
            let ci_runs_it_in_src_tauri = found
                .iter()
                .any(|&i| i > 0 && ci[i - 1] == "working-directory: src-tauri");
            assert_eq!(
                ci_runs_it_in_src_tauri,
                dir == "src-tauri",
                "gate `{name}` runs from `{dir}`, but ci.yml runs `{cmd}` from \
                 a different directory."
            );
        }
    }

    /// What `gates.sh --list --stdin` selects for a set of changed paths.
    #[cfg(unix)]
    fn selected(paths: &[&str]) -> String {
        use std::io::Write;
        use std::process::{Command, Stdio};

        let script = concat!(env!("CARGO_MANIFEST_DIR"), "/../scripts/gates.sh");
        let mut child = Command::new("bash")
            .args([script, "--list", "--stdin"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("bash runs scripts/gates.sh");
        child
            .stdin
            .take()
            .expect("piped stdin")
            .write_all(paths.join("\n").as_bytes())
            .expect("write paths");
        let out = child.wait_with_output().expect("gates.sh exits");
        assert!(
            out.status.success(),
            "gates.sh --list --stdin failed: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8(out.stdout)
            .expect("gate names are ASCII")
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
    }

    #[cfg(unix)]
    #[test]
    fn each_path_selects_the_gates_it_can_affect() {
        const RUST: &str = "fmt clippy clippy-mobi test test-mobi";
        let cases: Vec<(&str, String)> = vec![
            // The desktop frontend: no Rust code or test reads it.
            ("src/components/BookCard.tsx", "type-check vitest".into()),
            ("vite.config.ts", "type-check vitest".into()),
            // Rust sources. Vitest is selected because
            // `src/lib/errors.sync.test.ts` reads them.
            ("src-tauri/src/commands.rs", format!("{RUST} vitest")),
            ("src-tauri/tauri.conf.json", format!("{RUST} vitest")),
            // carrel depends on carrel-core, so a core change runs both
            // crates' tests.
            ("carrel-core/src/db.rs", format!("{RUST} core-test vitest")),
            // carrel-core's MOBI tests are the only reader of these.
            ("src-tauri/test-fixtures/alice.mobi", "core-test".into()),
            // The embedded web UI: routes, harness, specs.
            (
                "src-tauri/src/web_server/api.rs",
                format!("{RUST} vitest e2e"),
            ),
            (
                "src-tauri/examples/web_e2e_server.rs",
                format!("{RUST} vitest e2e"),
            ),
            ("e2e/core-smoke.spec.ts", "e2e".into()),
            ("playwright.config.ts", "e2e".into()),
            // Its assets hold no Rust, but carrel `include_str!`s them and
            // guard-tests them (`CACHE_VERSION` among others).
            (
                "src-tauri/src/web_server/static/app.js",
                "test test-mobi e2e".into(),
            ),
            // Dependencies. The manifests inside a crate directory must not
            // fall through to that crate's general rule, which has no audit.
            ("Cargo.lock", format!("{RUST} core-test audit e2e")),
            ("Cargo.toml", format!("{RUST} core-test audit e2e")),
            (
                "src-tauri/Cargo.toml",
                format!("{RUST} core-test audit e2e"),
            ),
            (
                "carrel-core/Cargo.toml",
                format!("{RUST} core-test audit e2e"),
            ),
            ("rust-toolchain.toml", format!("{RUST} core-test audit e2e")),
            (".cargo/audit.toml", "audit".into()),
            ("package.json", "type-check vitest e2e".into()),
            ("pnpm-lock.yaml", "type-check vitest e2e".into()),
            // Files a guard test in this directory includes.
            (".github/workflows/ci.yml", "test".into()),
            (".github/workflows/release.yml", "test".into()),
            ("packaging/macos/Read Me First.txt", "test".into()),
            ("scripts/gates.sh", "test".into()),
            // Prose and pictures affect no gate.
            ("CHANGELOG.md", String::new()),
            ("CLAUDE.md", String::new()),
            ("docs/USER_GUIDE.md", String::new()),
            ("screenshots/library.png", String::new()),
        ];
        for (path, expected) in cases {
            assert_eq!(selected(&[path]), expected, "gates selected for `{path}`");
        }
    }

    /// The safe direction for a path no rule places: over-test, never skip.
    #[cfg(unix)]
    #[test]
    fn a_path_no_rule_places_selects_every_gate() {
        let every_gate = gate_table()
            .iter()
            .map(|gate| gate.0)
            .collect::<Vec<_>>()
            .join(" ");
        assert_eq!(selected(&["Folio project icon update.zip"]), every_gate);
        assert_eq!(selected(&["docs/a.md", "new-dir/thing.bin"]), every_gate);
    }

    #[cfg(unix)]
    #[test]
    fn several_paths_select_the_union_in_table_order() {
        assert_eq!(
            selected(&["e2e/a.spec.ts", "docs/a.md", "src/App.tsx"]),
            "type-check vitest e2e"
        );
        assert_eq!(selected(&["docs/a.md", "README.md"]), "");
        assert_eq!(selected(&[]), "");
    }
}
