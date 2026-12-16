# TASK-015 上架 Chrome 应用商店、Edge 加载项商店、AMO

状态：材料已准备，待用户注册开发者账号并提交

## 材料（`store/`）

| 文件 | 内容 |
|---|---|
| `store/listing.md` | 名称、简介、详细描述、分类、链接；Chrome“隐私权做法”的单一用途、主机权限理由、数据使用声明；Edge 认证说明 |
| `store/privacy-policy.html` | 隐私政策，上传到 https://downloads.bitcoinpurity.org/pwc-bridge/privacy-policy.html 后把这个网址填进各商店 |
| `store/review-notes.md` | 给审核员：扩展做什么、如何从源码构建、如何用演示钱包测试 |
| `store/images/` | 4 张 1280×800 截图、440×280 宣传图、300×300 商店图标；由 `node scripts/store-images.mjs` 生成（需先 `npm run build` 和 `npm run build:wallet`） |

每个 zip 带 `THIRD_PARTY_LICENSES.txt`（打包进去的第三方包的 MIT 许可声明）。

`web-ext lint` 对 `dist/firefox` 的检查：0 错误、0 警告、0 提示（2026-12-16）。

## 待用户决定或提供

- 把 `store/privacy-policy.html` 上传到上面的网址（隐私政策的联系方式是仓库的 GitHub issues）。
- 截图是否换成用 PurityWallet 实拍的（现在是 pwc-spec 演示钱包 “PWC Provider” 和本仓库的测试网页）。

## 每次提交的步骤

1. 按 README 发布版本：推送 `v<版本>` 标签，从 GitHub Release 下载 `pwc-bridge-chrome-v<版本>.zip` 和 `pwc-bridge-firefox-v<版本>.zip`。
2. AMO 还要源码包。在仓库根目录（子模块已检出）执行，`V` 换成版本标签：

```bash
V=v0.1.0 && rm -rf /tmp/pwc-bridge-source && mkdir -p /tmp/pwc-bridge-source/vendor/pwc-spec
```

```bash
git archive "$V" | tar -x -C /tmp/pwc-bridge-source
```

```bash
git -C vendor/pwc-spec archive "$(git rev-parse "$V:vendor/pwc-spec")" | tar -x -C /tmp/pwc-bridge-source/vendor/pwc-spec
```

```bash
tar -czf "pwc-bridge-source-$V.tar.gz" -C /tmp pwc-bridge-source
```

   已验证：解开源码包后 `npm ci && npm run build` 得到的 `dist/firefox`、`dist/chrome` 与原构建逐字节相同。

3. 上传：

| 商店 | 账号 | 上传 | 另填 |
|---|---|---|---|
| Chrome 应用商店（Developer Dashboard） | 一次性 5 美元，须验证邮箱 | chrome zip | 商店信息、图片、“隐私权做法”（`store/listing.md`）、隐私政策网址 |
| Edge 加载项商店（Partner Center） | 免费 | 同一个 chrome zip | 商店信息、图片、认证说明 |
| AMO（addons.mozilla.org，公开列出） | 免费 | firefox zip | 源码包、`store/review-notes.md` 填进 “Notes to reviewer”、许可证选 MIT、隐私政策网址 |

## 注意

- Firefox 的扩展 ID `pwc-bridge@puritywallet` 第一次提交后不能再改。
- 从商店安装的扩展与“加载已解压”的扩展 ID 不同，已有的配对不会带过去，须重新配对。
- 新版本的 `version` 必须比商店里的大。
