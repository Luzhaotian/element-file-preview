/**
 * 提交信息规范（Conventional Commits）。
 *
 * 格式：<type>(<scope>): <subject>
 * 例：
 *   feat(pdf): 缩略图只渲染封面页
 *   fix(viewer): 图片拖拽偏移被 margin:auto 覆盖
 *   chore(release): 1.1.0
 *
 * 类型：feat / fix / docs / style / refactor / perf / test / build / ci / chore / revert
 */
module.exports = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      2,
      "always",
      [
        "feat",
        "fix",
        "docs",
        "style",
        "refactor",
        "perf",
        "test",
        "build",
        "ci",
        "chore",
        "revert",
      ],
    ],
    // 中文描述不强制小写
    "subject-case": [0],
    // 禁止英文句点结尾（中文句号「。」允许）
    "subject-full-stop": [2, "never", "."],
    // 允许空 body / 长行（中文换行不便）
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
    // 中文标题按字符数算，放宽到 100
    "header-max-length": [2, "always", 100],
  },
};
