"""生成测试用 GIF 样本（Pillow），并写出 expected.json（独立的对照基准）。

expected.json 中的 durations_ms 是每个样本的预期帧时长（毫秒），
对应 GIF 里的 DelayTime = durations_ms / 10（0 按 4 处理，由 verify 换算）。
"""
import json
import os
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(OUT, exist_ok=True)

expected = []


def solid_rgb(w, h, colors):
    return [Image.new("RGB", (w, h), c) for c in colors]


def save_gif(name, width, height, frames, durations_ms, **kw):
    path = os.path.join(OUT, name)
    frames[0].save(
        path,
        save_all=True,
        append_images=frames[1:],
        duration=durations_ms,
        loop=0,
        optimize=False,
        **kw,
    )
    expected.append({
        "file": name,
        "width": width,
        "height": height,
        "durations_ms": list(durations_ms),
    })
    print("wrote", name, os.path.getsize(path), "bytes")


def patch_first_gce_delay(path, delay_cs=0):
    """把第一个 Graphic Control Extension 的 DelayTime 改成 delay_cs（1/100s）。"""
    data = bytearray(open(path, "rb").read())
    for i in range(len(data) - 7):
        if data[i:i + 3] == b"\x21\xf9\x04":
            data[i + 4] = delay_cs & 0xFF
            data[i + 5] = (delay_cs >> 8) & 0xFF
            break
    else:
        raise RuntimeError("GCE not found in " + path)
    open(path, "wb").write(data)


# 1) 等延迟 3 帧
save_gif("equal-delay.gif", 40, 30,
         solid_rgb(40, 30, [(255, 0, 0), (0, 255, 0), (0, 0, 255)]),
         [100, 100, 100])

# 2) 不等延迟 4 帧
save_gif("unequal-delay.gif", 64, 48,
         solid_rgb(64, 48, [(255, 0, 0), (0, 255, 0), (0, 0, 255), (255, 255, 0)]),
         [50, 200, 80, 120])

# 3) 含 0 延迟（先用 100ms 生成，再把第一帧 GCE delay 改成 0）
p = os.path.join(OUT, "zero-delay.gif")
save_gif("zero-delay.gif", 32, 32,
         solid_rgb(32, 32, [(255, 0, 0), (0, 255, 0), (0, 0, 255)]),
         [100, 100, 100])
patch_first_gce_delay(p, 0)
expected[-1]["durations_ms"] = [0, 100, 100]

# 4) 单帧
save_gif("single-frame.gif", 24, 24,
         solid_rgb(24, 24, [(128, 128, 128)]),
         [200])

# 5) 1-bit 两色 GIF（验证小 Global Color Table）
frames_1bit = []
for k in range(2):
    im = Image.new("1", (16, 16), 0)
    for y in range(16):
        for x in range(16):
            if (x + y + k) % 2 == 0:
                im.putpixel((x, y), 1)
    frames_1bit.append(im.convert("P"))
save_gif("two-color.gif", 16, 16, frames_1bit, [500, 500])

# 6) 256 色 GIF
palette = []
for i in range(256):
    palette += [i, (i * 37) % 256, (i * 91) % 256]
frames_256 = []
for k in range(4):
    im = Image.new("P", (48, 48))
    im.putpalette(palette)
    px = im.load()
    for y in range(48):
        for x in range(48):
            px[x, y] = (x + y + k * 17) % 256
    frames_256.append(im)
save_gif("palette-256.gif", 48, 48, frames_256, [100, 100, 100, 100])

with open(os.path.join(OUT, "expected.json"), "w", encoding="utf-8") as f:
    json.dump(expected, f, ensure_ascii=False, indent=2)
    f.write("\n")
print("wrote expected.json")
