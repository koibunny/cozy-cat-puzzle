# 猫咪挤一挤 Android

安卓客户端使用系统WebView运行随APK打包的完整游戏。JavaScript、3D模型、关卡与Three.js全部来自本仓库，以本地HTTPS资源地址加载；无需启动电脑服务。应用不申请联网、存储或账号权限。

当前构建目标为Android 16/API 36，最低Android 8/API 26，需要设备图形环境支持WebGL2及较新的Android System WebView。屏幕固定竖屏，状态栏和导航栏通过系统安全区布局避让。

系统返回键优先关闭游戏弹窗、取消正在拖动的猫，再显示退出确认。切后台保存有效布局、暂停有效计时和音频。导出记录通过系统“保存文件”界面完成，不申请整个存储空间的访问权限。

## 构建

需要JDK 17、Android SDK 36、Build Tools 36.0.0与Gradle 8.13。项目使用Android Gradle Plugin 8.13.2。

在仓库根目录执行：

```sh
node 04-可玩原型/scripts/prepare-android.mjs
gradle -p 05-安卓 :app:assembleDebug
```

发布构建使用外部签名文件，环境变量为 `COZY_KEYSTORE_PATH`、`COZY_STORE_PASSWORD`、`COZY_KEY_ALIAS`、`COZY_KEY_PASSWORD`，然后执行 `gradle -p 05-安卓 :app:assembleRelease`。签名私钥和密码不进入仓库；GitHub构建从仓库Secrets恢复持久签名，以支持后续覆盖安装。

游戏运行资源和安卓测试夹具由prepare脚本生成，不提交重复副本。网页存档与安卓应用存档分别保存在各自环境，首次安装APK不会自动读取电脑浏览器进度。

## 设备检查

GitHub工作流 [Android build and device checks](../.github/workflows/android.yml) 编译发布包、验证签名，并在Android模拟设备上使用原生触摸事件逐关操作。测试同时检查安全区、后台计时、返回键、刷新恢复、最终关结算和图鉴。

V0.4加入系统文件保存验收：从游戏设置进入Android“保存文件”界面，填写文件名并保存，再通过返回的文档地址读取JSON，核对记录数量与内容。完整检查先完成20关，再验证导出20条记录；手动运行工作流时可选export，仅检查当前初始存档的系统导出。

V0.5加入背景音乐验收：原生触摸开关、音量、刷新记忆，以及实际Home切后台和返回后的音频状态与信号。手动工作流可选audio，只检查这些音频行为；完整full检查同时覆盖音频、20关和系统导出。测试测量解码后的音频信号，模拟器未检查实体扬声器听感。

```sh
gradle -p 05-安卓 :app:connectedDebugAndroidTest
```

测试APK使用独立的`.debug`包名，测试入口只在调试构建开放。模拟设备报告和截图随构建Artifact保存；它们不能替代真实手机性能和真人试玩。

云端设备脚本直接调用AndroidJUnitRunner，保留被测应用及其截图，防止Gradle测试清理阶段删除诊断存档。检查由结果JSON中的通过状态与全部关卡完成记录共同裁决。

V0.3.0另有独立的签名APK启动检查工作流：复用通过全关检查时构建的同一份APK，校验SHA256，在断网模拟器中安装并保留启动后的屏幕、进程与日志供直接验看。模拟器的软件绘图可能延迟呈现，不能只凭固定时刻的加载截图推断最终画面。

V0.4的主工作流已将签名发行包启动截图延后，并检查发行进程。调试包的游戏内截图等待WebView视觉状态就绪后再截取。实际画面仍需直接验看，模拟器结果不代表真实手机表现。

安装包、检查状态与下载入口以项目根目录说明和对应版本验证报告为准。TapTap资料、资质、提审和正式发行另行处理。
