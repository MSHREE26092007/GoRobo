export function diagnostics(log: string) {
  const errors: { line: number; message: string }[] = []
  for (const raw of log.split("\n")) {
    const match = raw.match(/Sketch\.ino:(\d+)(?::\d+)?:\s*(?:fatal )?error:\s*(.+)/i)
    if (match) errors.push({ line: Number(match[1]), message: match[2] })
    if (errors.length >= 8) break
  }
  return errors
}

export function hint(message: string) {
  if (/expected ['‘]?[;]/i.test(message))
    return "Check the end of the previous statement for a missing semicolon."
  if (/was not declared|does not name a type/i.test(message))
    return "Check spelling and capital letters. Define each variable before using it."
  if (/expected ['‘]?[})\]]|at end of input/i.test(message))
    return "Check that every opening brace, bracket and parenthesis has a matching partner."
  if (/no such file or directory/i.test(message))
    return "Check the library name. This page has Servo, LiquidCrystal, Wire, SPI, SoftwareSerial, EEPROM, Stepper and DHT."
  if (/undefined reference/i.test(message))
    return "Check that setup(), loop() and every called function have a definition."
  if (/invalid conversion|cannot convert/i.test(message))
    return "Compare the value you passed with the type the function expects."
  return "Start with the first error. Fix it and compile again before working through the rest."
}
