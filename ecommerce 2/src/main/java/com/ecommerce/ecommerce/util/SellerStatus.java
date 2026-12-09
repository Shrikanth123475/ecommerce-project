package com.ecommerce.ecommerce.util;

import com.ecommerce.ecommerce.Entity.User;

/**
 * A seller account starts PENDING and can only act once an admin APPROVES it.
 * Merchants created before approval existed have no status; they count as approved.
 */
public final class SellerStatus {

    public static final String PENDING = "PENDING";
    public static final String APPROVED = "APPROVED";
    public static final String REJECTED = "REJECTED";

    private SellerStatus() {
    }

    /** The status to show for a merchant (null for accounts that aren't merchants). */
    public static String effective(User user) {
        if (!"MERCHANT".equals(user.getRole())) {
            return null;
        }
        return user.getSellerStatus() == null ? APPROVED : user.getSellerStatus();
    }

    public static boolean isApproved(User user) {
        return APPROVED.equals(effective(user));
    }

    /** The Spring Security authority this account gets. Pending or rejected sellers are just customers. */
    public static String authorityFor(User user) {
        if ("ADMIN".equals(user.getRole())) {
            return "ROLE_ADMIN";
        }
        if (isApproved(user)) {
            return "ROLE_MERCHANT";
        }
        return "ROLE_CUSTOMER";
    }
}
