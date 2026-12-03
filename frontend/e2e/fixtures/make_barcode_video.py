"""Write a Y4M video showing an EAN-13 barcode, for Chrome's fake camera.

Usage: python make_barcode_video.py <13-digit code> <out.y4m>
"""
import sys

L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"]
R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"]
PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"]


def check_digit(first12: str) -> int:
    total = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(first12))
    return (10 - total % 10) % 10


def ean13_modules(code: str) -> str:
    assert len(code) == 13 and code.isdigit(), "need 13 digits"
    assert check_digit(code[:12]) == int(code[12]), "bad check digit"
    parity = PARITY[int(code[0])]
    left = "".join((L if p == "L" else G)[int(d)] for p, d in zip(parity, code[1:7]))
    right = "".join(R[int(d)] for d in code[7:])
    return "101" + left + "01010" + right + "101"


def main() -> None:
    code, out = sys.argv[1], sys.argv[2]
    width, height, module = 640, 480, 4
    bits = ean13_modules(code)  # 95 modules
    x0 = (width - len(bits) * module) // 2
    y0, y1 = 140, 340
    row_bar = bytearray(255 for _ in range(width))
    for i, bit in enumerate(bits):
        if bit == "1":
            for x in range(x0 + i * module, x0 + (i + 1) * module):
                row_bar[x] = 16
    white = bytes(255 for _ in range(width))
    y_plane = b"".join(bytes(row_bar) if y0 <= y < y1 else white for y in range(height))
    chroma = bytes(128 for _ in range((width // 2) * (height // 2)))
    with open(out, "wb") as f:
        f.write(f"YUV4MPEG2 W{width} H{height} F10:1 Ip A1:1 C420jpeg\n".encode())
        for _ in range(20):
            f.write(b"FRAME\n" + y_plane + chroma + chroma)
    print(f"wrote {out} ({len(bits)} modules, code {code})")


if __name__ == "__main__":
    main()
