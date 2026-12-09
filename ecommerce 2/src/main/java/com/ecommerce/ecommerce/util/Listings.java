package com.ecommerce.ecommerce.util;

import com.ecommerce.ecommerce.Entity.Product;
import com.ecommerce.ecommerce.Entity.User;

/**
 * Which products customers may see and buy: not removed by the seller (soft delete), and the seller
 * is still approved. A product nobody owns stays visible so a shop without a merchant still works.
 */
public final class Listings {

    private Listings() {
    }

    public static boolean isActive(Product product) {
        return product.getActive() == null || product.getActive();
    }

    public static boolean isVisible(Product product) {
        if (!isActive(product)) {
            return false;
        }
        User owner = product.getOwner();
        return owner == null || SellerStatus.isApproved(owner);
    }
}
