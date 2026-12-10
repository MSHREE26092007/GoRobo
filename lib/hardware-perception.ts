export type PlayerMode = "camera" | "upload" | "samples" | "radar"

export const DEFAULT_HARDWARE_PLAYER_MODE: PlayerMode = "camera"
export const INITIAL_HARDWARE_HUD_STATUS = "CAMERA STANDBY"

export interface HardwareSample {
  id: string
  label: string
  subtitle: string
  icon: string
  image: string
}

export const HARDWARE_SAMPLES: HardwareSample[] = [
  {
    id: "arduino-uno",
    label: "Arduino Uno R3",
    subtitle: "ATmega328P DIP",
    icon: "🔌",
    image: "/images/products/arduino-uno-r3-atmega328p-compaitable-dip-version.png",
  },
  {
    id: "esp32",
    label: "ESP32 DevKit V1",
    subtitle: "Dual-Core Wi-Fi + BLE",
    icon: "📶",
    image: "/images/products/37-in-one-sensor-kit-for-arduino-raspberry-pi-esp32.png",
  },
  {
    id: "hc-sr04",
    label: "HC-SR04 Ultrasonic",
    subtitle: "2cm - 400cm Distance",
    icon: "📡",
    image: "/images/products/hc-sr04-ultrasonic-sensor-for-arduino-raspberry-pi.png",
  },
  {
    id: "l298n",
    label: "L298N Motor Driver",
    subtitle: "Dual H-Bridge 2A",
    icon: "⚙️",
    image: "/images/products/l298n-dual-h-bridge-motor-driver-module-dc-stepper-motor-controller-for-arduino-raspberry-pi.png",
  },
  {
    id: "sg90",
    label: "SG90 Micro Servo",
    subtitle: "9g 180° Precision",
    icon: "🤖",
    image: "/images/products/combo-sg-90-tower-pro-servo-motor-2-pieces.png",
  },
  {
    id: "oled-096",
    label: '0.96" I2C OLED',
    subtitle: "128x64 SSD1306",
    icon: "🖥️",
    image: "/images/products/0-96-inch-oled-display-module-spi-i2c-4-pin-blue-for-arduino-esp32-raspberry-pi.png",
  },
]
