// Written for this site, not part of Arduino's library. avr-libc keeps these two functions in a chip
// library that the browser compiler does not have. See "Reading and writing the EEPROM", ATmega328P datasheet.
#include <avr/io.h>
#include <avr/interrupt.h>

extern "C" uint8_t eeprom_read_byte(const uint8_t *address) {
  while (EECR & _BV(EEPE)) {}
  EEAR = (uint16_t)address;
  EECR |= _BV(EERE);
  return EEDR;
}

extern "C" void eeprom_write_byte(uint8_t *address, uint8_t value) {
  while (EECR & _BV(EEPE)) {}
  EEAR = (uint16_t)address;
  EEDR = value;
  uint8_t before = SREG;
  cli();  // EEPE must follow EEMPE within four clock cycles.
  EECR |= _BV(EEMPE);
  EECR |= _BV(EEPE);
  SREG = before;
}
