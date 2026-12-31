"""Numbers with their noun: 1 «مقرر واحد»، 2 «مقررين»، 3 to 10 «3 مقررات»، then «11 مقرر»."""


def counted(n: int, one: str, few: str, two: str) -> str:
    if n == 1:
        return f"{one} واحد"
    if n == 2:
        return two
    return f"{n} {few if 3 <= n % 100 <= 10 else one}"
