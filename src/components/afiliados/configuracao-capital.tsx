"use client"

import { useState } from "react"
import { CapitalAllocationWidget } from "@/components/afiliados/capital-allocation-widget"
import { ModalPortfolioConfig } from "@/components/afiliados/modal-portfolio-config"

export function ConfiguracaoCapital() {
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState(0)
  return (
    <>
      <CapitalAllocationWidget key={key} onConfigure={() => setOpen(true)} />
      <ModalPortfolioConfig
        open={open}
        onClose={() => setOpen(false)}
        onSuccess={() => {
          setOpen(false)
          setKey((k) => k + 1)
        }}
      />
    </>
  )
}
