"""Gera os ícones do app (192, 512, 512 maskable, 180 apple-touch)."""
from PIL import Image, ImageDraw

BLUE = (11, 92, 173)
BLUE_DARK = (8, 60, 120)
GREEN = (31, 148, 92)
WHITE = (255, 255, 255)
MINT = (224, 244, 233)


def desenhar(base_size, maskable=False):
    """Desenha cartela de bingo sobre fundo azul."""
    img = Image.new("RGB", (base_size, base_size), BLUE)
    d = ImageDraw.Draw(img)

    if maskable:
        # margem de segurança: conteúdo dentro dos 80% centrais
        m = base_size * 0.10
    else:
        m = base_size * 0.04

    # cartela (retângulo arredondado) branca
    pad = m * 1.1
    card_w = base_size - pad * 2
    card_h = base_size * 0.62
    top = base_size * 0.16
    box = [pad, top, pad + card_w, top + card_h]

    d.rounded_rectangle(box, radius=int(base_size * 0.06), fill=WHITE)

    # grade 5x5 de células com alternância de cor
    margem_grade = pad * 0.7
    g_pad = base_size - margem_grade * 2
    n = 5
    gap = max(2, int(base_size * 0.012))
    cell_w = (g_pad - gap * (n - 1)) / n
    cell_h = card_h * 0.62

    for i in range(n):
        for j in range(n):
            x0 = margem_grade + i * (cell_w + gap)
            y0 = top + card_h * 0.19 + j * (cell_h + gap)
            if (i + j) % 2 == 0:
                d.rounded_rectangle(
                    [x0, y0, x0 + cell_w, y0 + cell_h],
                    radius=int(base_size * 0.02),
                    fill="#dce8f8",
                )

    # três células "marcadas" em verde, para sugerir bingo
    def celula_marked(i, j, color=GREEN):
        x0 = margem_grade + i * (cell_w + gap)
        y0 = top + card_h * 0.19 + j * (cell_h + gap)
        d.rounded_rectangle(
            [x0, y0, x0 + cell_w, y0 + cell_h],
            radius=int(base_size * 0.02),
            fill=color,
        )

    celula_marked(0, 1)
    celula_marked(2, 2)
    celula_marked(4, 3)

    # selo "META 6.000" embaixo
    try:
        font_big = ImageFont.truetype("DejaVuSans-Bold.ttf", int(base_size * 0.095))
        font_small = ImageFont.truetype("DejaVuSans-Bold.ttf", int(base_size * 0.055))
    except Exception:
        font_big = ImageFont.load_default()
        font_small = ImageFont.load_default()

    label = "6.000"
    lw = d.textlength(label, font=font_big)
    d.text(((base_size - lw) / 2, base_size * 0.86), label, fill=WHITE, font=font_big)

    sub = "META DO ANO"
    sw = d.textlength(sub, font=font_small)
    d.text(((base_size - sw) / 2, base_size * 0.86 + base_size * 0.11), sub, fill="#bcd6f2", font=font_small)

    return img


try:
    from PIL import ImageFont
except ImportError:
    pass


def main():
    desenhar(192, maskable=False).save("icons/icon-192.png")
    desenhar(512, maskable=False).save("icons/icon-512.png")
    desenhar(512, maskable=True).save("icons/icon-maskable-512.png")
    desenhar(180, maskable=False).save("icons/apple-touch-icon.png")
    print("ícones gerados")


if __name__ == "__main__":
    main()