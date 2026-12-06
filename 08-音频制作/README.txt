猫咪挤一挤 · 午后小憩 — 背景音乐
制作日期：2026-12-06

生成方式：即梦画布，Seed Music 1.0 Preview，music 模式。
画布：https://jimeng.jianying.com/ai-tool/ai-canvas/7d6ce4ac-a7c2-43da-b0b1-85079873e63b
节点：node_hqx2k0b29k
资源：fc6b805d-339f-4eed-bbb2-efdeb65bc17a
原音频：午后小憩-生成原音频.mp3，60.029375秒，44.1kHz立体声。
原文件SHA256：3be827fa1ba2fc825c01a7060a7af441eeb2d2bac326884c79f9db0232b21cc2

创作要求：60秒舒缓的猫咪午后小憩游戏背景纯音乐，约64 BPM，C大调。
柔和毛毡钢琴、轻柔尼龙弦吉他、少量音乐盒和温暖铺底；简洁、安静、可循环。
不要人声、猫叫、强烈鼓点和明显收尾。以上是生成要求，并非人工听审结论。

游戏文件：04-可玩原型/src/audio/afternoon-nap.ogg
格式：Ogg Vorbis，44.1kHz立体声，58.0秒，854046字节。
处理：将最初2秒移到结尾，与末尾2秒做等功率交叉淡化，接回原第2秒；
响度目标 -20 LUFS，真峰值目标 -3 dBTP，LRA 7，Vorbis质量4。
完整解码测得峰值 -4.804322 dBFS，平均RMS -20.955073 dBFS，无削波。

FFmpeg滤镜：
[0:a]atrim=start=2:end=60,asetpts=PTS-STARTPTS[main];
[0:a]atrim=start=0:end=2,asetpts=PTS-STARTPTS[head];
[main][head]acrossfade=d=2:c1=qsin:c2=qsin,loudnorm=I=-20:TP=-3:LRA=7
编码参数：-ar 44100 -c:a libvorbis -q:a 4

默认音量35%。首次用户交互后播放，开关与操作音效独立；设置音量会保存在本机。
后台暂停AudioContext，返回后继续同一轨道。浏览器和安卓使用同一份音频。
