"use client";

import { useState } from "react";
import { People, type ShopOption } from "./people";

export function PeoplePage({ shops, currentUserId, initialShop }: { shops: ShopOption[]; currentUserId: string; initialShop: string }) {
  const [shop, setShop] = useState(initialShop);
  return <People shops={shops} currentUserId={currentUserId} shopFilter={shop} onShopFilter={setShop} />;
}
