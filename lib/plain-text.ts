/**
 * Some product texts were saved with web codes in them, such as `1/4&#8243;` for 1/4″.
 * This gives the character itself. Codes for plain keyboard characters stay as they are,
 * so a text can never turn into a tag.
 */
export function plainText(text: string): string {
  return text.replace(/&amp;/gi, "&").replace(/&#(x[0-9a-f]+|\d+);/gi, (code, number: string) => {
    const point = Number(number.replace(/^x/i, "0x"))
    return point > 0xa0 && point <= 0x10ffff ? String.fromCodePoint(point) : code
  })
}
