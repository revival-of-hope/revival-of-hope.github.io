博客主页: "https://revival-of-hope.github.io"

## 本地预览与发布

安装 Hugo Extended、Go、Dart Sass、Python 3.11 或更新版本；安装 FFmpeg 可自动读取歌曲标签和提取内嵌封面。

```sh
python scripts/site.py serve
python scripts/site.py build --minify
```

预览命令会监测 `musics/` 的新增、删除和替换，自动更新歌单。直接运行 `hugo` 前需要先执行 `python scripts/prepare-media.py`。GitHub Actions 已自动执行该步骤。

## 音乐

将可公开播放的音频放入根目录 `musics/`，允许子文件夹。不需要维护歌单。

- 自动扫描 MP3、M4A、AAC、FLAC、OGG、Opus、WAV；能否解码取决于浏览器。
- 优先读取内嵌标题、歌手、专辑、封面；缺失时显示文件名和默认图标。
- 按相对路径排序；音频按需加载，首次播放需要点击。
- 音频元素保留在页面外壳里，站内文章、搜索、归档、图库及前进后退不重新创建音频。刷新、离站或加载失败后回退普通导航会中断播放。
- 保存歌曲、进度、音量与循环模式；刷新后不会擅自自动播放。
- `data/generated/` 和 `static/generated/` 是自动生成目录，不要手工放文件；本地与 CI 每次构建重新生成。

## 图库

将图片放到根目录 `images/`。图片自动收录，`images/待用/` 不参与构建，也不提交 Git。

例如 `12345678_p0-作品名称.webp` 会显示“作品名称”，并生成 `https://www.pixiv.net/artworks/12345678` 原作入口。不符合该命名的文件仍会展示，但不会编造出处或作者。图库支持 JPEG、PNG、WebP、GIF，构建时生成缩略图；点击加载原图。图片公开展示需取得相应许可。

桌面播放器和图库入口位于右侧；小屏幕显示底部可展开播放器及图库入口。

## Stack 更新

当前固定 Stack v4.0.4，主题更新工作流仅手动触发；移除了重复部署流程，以 `deploy.yml` 为准。

定制通过项目级模板和资源覆盖实现。`assets/ts/main.ts` 是主题适配入口；`assets/ts/site.ts` 管理持续播放、局部导航和页面功能生命周期。升级主题时需验证侧栏结构、菜单与配色导入，以及以下覆盖：搜索、评论、文章图片、数学公式和 Mermaid。`assets/ts/mermaid.ts` 基于主题原实现增加页面离开时的清理，保留缩放弹窗，升级时需同步检查。

升级后先完整构建，再检查站内连续导航、浏览器前进后退、搜索、目录、代码复制、评论、图片查看、暗色模式和移动端。

保留全文 RSS；其 XML 约 16 MB，因此跳过 XML 压缩，继续压缩 HTML、CSS 和 JavaScript，避免发布时耗时过长。
