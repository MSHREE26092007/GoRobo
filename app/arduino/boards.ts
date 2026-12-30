export type BoardKind = "uno" | "esp" | "ask" | "other"

const GENUINE: Record<number, string> = {
  0x0001: "Arduino Uno", 0x0043: "Arduino Uno", 0x0243: "Arduino Uno",
  0x0010: "Arduino Mega 2560", 0x0042: "Arduino Mega 2560", 0x0210: "Arduino Mega 2560", 0x0242: "Arduino Mega 2560",
  0x0036: "Arduino Leonardo", 0x8036: "Arduino Leonardo", 0x0037: "Arduino Micro", 0x8037: "Arduino Micro",
  0x0058: "Arduino Nano Every", 0x0069: "Arduino Uno R4", 0x1002: "Arduino Uno R4",
}
/** USB chips that many different boards share, so their numbers alone do not name the board. */
const SHARED: Record<number, string> = { 0x1a86: "CH340", 0x10c4: "CP210x", 0x0403: "FTDI" }

/** What the USB numbers say about a board. "ask" means that the board itself must be asked. */
export function boardOf({ usbVendorId: vendor, usbProductId: product }: SerialPortInfo): { name: string; kind: BoardKind } {
  if (vendor === 0x2341 || vendor === 0x2a03) {
    const name = GENUINE[product ?? -1] ?? "Arduino board"
    return { name, kind: name === "Arduino Uno" ? "uno" : name === "Arduino board" ? "ask" : "other" }
  }
  if (vendor === 0x303a) return { name: "ESP32 board with its own USB", kind: "esp" }
  const chip = SHARED[vendor ?? -1]
  return { name: chip ? `Board with a ${chip} USB chip` : "Board on a serial port", kind: "ask" }
}
