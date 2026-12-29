"use client"

import type { Product } from "@/lib/products"
import { AutomationSequence } from "./AutomationSequence"
import { DeliveryMap } from "./DeliveryMap"
import { Missions } from "./Missions"
import { PartsBelt } from "./PartsBelt"
import { ProductShowcase } from "./ProductShowcase"
import { RoboticsHero } from "./RoboticsHero"
import { SimulatorPreview } from "./SimulatorPreview"
import { VirtualLab } from "./VirtualLab"
import styles from "./experience.module.css"

/**
 * The 3D part of the homepage. All text, links and buttons are ordinary
 * server-rendered HTML; the 3D scenes load later, on top of still images.
 */
export function HomeExperience({ onOpenProduct }: { onOpenProduct: (product: Product) => void }) {
  return (
    <div className={styles.experience}>
      <RoboticsHero />
      <AutomationSequence />
      <Missions />
      <ProductShowcase onOpenProduct={onOpenProduct} />
      <PartsBelt onOpenProduct={onOpenProduct} />
      <DeliveryMap />
      <VirtualLab />
      <SimulatorPreview />
    </div>
  )
}
