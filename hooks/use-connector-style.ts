"use client"

import { useSyncExternalStore } from "react"

import {
  getConnectorStyle,
  getServerConnectorStyle,
  subscribeConnectorStyle,
  type ConnectorStyle,
} from "@/lib/connector-defaults"

/** The connector style this user last chose, copied onto new edges. */
export function useConnectorStyle(): ConnectorStyle {
  return useSyncExternalStore(
    subscribeConnectorStyle,
    getConnectorStyle,
    getServerConnectorStyle,
  )
}
