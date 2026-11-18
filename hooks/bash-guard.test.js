// Run: node ~/.claude/hooks/bash-guard.test.js
"use strict";
const { check } = require("./bash-guard.js");

const BLOCK = [
  "sed -i 's/a/b/' file.sql",
  "sed -i.bak 's/a/b/' f",
  "sed --in-place -e 's/a/b/' f",
  "sed -ni 's/a/b/p' f",
  "cd x && sed -i 's/a/b/' f",
  "find . -name '*.md' -exec sed -i 's/a/b/' {} +",
  "ls | xargs sed -i 's/a/b/'",
  "git checkout -- file.js",
  "git checkout .",
  "git checkout -f main",
  "git -C repo checkout -- a",
  "git restore file.js",
  "git restore --worktree --staged file.js",
  "git restore .",
  "git reset --hard",
  "git reset --hard HEAD~1",
  "git stash",
  "git stash -u",
  "git stash pop",
  "git stash save foo",
  "git stash clear",
  "git stash push -u",
  "git clean -fd",
  "git clean --force",
  "git push --force",
  "git push -f origin main",
  "git push --force-with-lease",
  "git push origin +main",
  "git commit -m x --no-verify",
  "git commit -nm x",
  "git push --no-verify",
  "FOO=1 git reset --hard",
  "git status; git reset --hard",
  "sudo git clean -fdx",
];

const ALLOW = [
  "sed 's/a/b/' file",
  "sed -n '1,5p' file",
  "sed -E -e 's/a/b/' file > out",
  "git status",
  "git checkout main",
  "git checkout -b feature/x",
  "git switch main",
  "git restore --staged file.js",
  "git reset --soft HEAD~1",
  "git reset HEAD file",
  "git stash push -u -m tag-123",
  "git stash apply abc123",
  "git stash list",
  "git stash drop stash@{0}",
  "git stash show -p",
  "git clean -n",
  "git push origin main",
  "git push -u origin branch",
  "git commit -m 'fix: git reset --hard is blocked'",
  "echo 'sed -i is blocked' > note.txt",
  "git commit -F - <<'EOF'\nsed -i and git reset --hard in a message\nEOF",
  "gh pr merge 5 --merge --delete-branch",
  "git log --oneline -n 5",
  "git diff --stat",
  "git branch -d old",
];

let failed = 0;
for (const c of BLOCK) {
  if (!check(c)) { console.log("NOT BLOCKED:", JSON.stringify(c)); failed++; }
}
for (const c of ALLOW) {
  const r = check(c);
  if (r) { console.log("WRONGLY BLOCKED:", JSON.stringify(c), "->", r.reason.slice(0, 60)); failed++; }
}
// PowerShell tool: same rules, PowerShell quoting.
const PS_BLOCK = [
  "git reset --hard",
  "git checkout -- file.js",
  "git checkout .",
  "git stash",
  "git stash pop",
  "git clean -fd",
  "git push --force origin main",
  "git push -f",
  "git commit -m 'x' --no-verify",
  "git status; git reset --hard",
  "git status\ngit reset --hard",
  "& git reset --hard",
  "& 'C:\\Program Files\\Git\\cmd\\git.exe' reset --hard",
  "git.exe checkout -- a.txt",
  "git `\n  reset --hard",
  "Get-ChildItem | ForEach-Object { git restore $_.Name }",
  "if ($true) { git clean -fdx }",
  "sed -i 's/a/b/' file",
  "git -C 'D:\\my repo' checkout -- x",
];
const PS_ALLOW = [
  "git status",
  "git checkout main",
  "git stash push -u -m tag-1",
  "git stash list",
  "git restore --staged a.txt",
  "git push origin main",
  "git commit -m \"docs: explain git reset --hard\"",
  "git commit -m 'it''s about git reset --hard'",
  "git commit -m \"say `\"git clean -f`\" here\"",
  "Write-Output 'git reset --hard'",
  "$msg = @'\ngit reset --hard\nsed -i\n'@\ngit status",
  "Get-Content a.txt | Select-String 'sed -i'",
  "git log --oneline -n 5",
];
for (const c of PS_BLOCK) {
  if (!check(c, true)) { console.log("PS NOT BLOCKED:", JSON.stringify(c)); failed++; }
}
for (const c of PS_ALLOW) {
  const r = check(c, true);
  if (r) { console.log("PS WRONGLY BLOCKED:", JSON.stringify(c), "->", r.reason.slice(0, 60)); failed++; }
}

const total = BLOCK.length + ALLOW.length + PS_BLOCK.length + PS_ALLOW.length;
console.log(failed ? `${failed} failed` : `all ${total} cases pass`);
process.exit(failed ? 1 : 0);
