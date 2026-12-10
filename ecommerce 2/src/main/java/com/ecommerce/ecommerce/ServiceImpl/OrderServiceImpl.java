package com.ecommerce.ecommerce.ServiceImpl;

import java.util.Comparator;
import jakarta.persistence.LockModeType;
import jakarta.persistence.EntityManager;
import org.springframework.transaction.annotation.Transactional;
import com.ecommerce.ecommerce.DTO.MerchantOrderResponseDTO;
import com.ecommerce.ecommerce.DTO.OrderItemResponseDTO;
import com.ecommerce.ecommerce.DTO.OrderResponseDTO;
import com.ecommerce.ecommerce.Entity.*;
import com.ecommerce.ecommerce.DTO.DeliveryAddressDTO;
import com.ecommerce.ecommerce.Entity.Address;
import com.ecommerce.ecommerce.Repository.AddressRepository;
import com.ecommerce.ecommerce.Repository.CartItemRepository;
import com.ecommerce.ecommerce.Repository.CartRepository;
import com.ecommerce.ecommerce.Repository.OrderRepository;
import com.ecommerce.ecommerce.Repository.ShipmentRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import com.ecommerce.ecommerce.Service.AuditService;
import com.ecommerce.ecommerce.Service.NotificationService;
import com.ecommerce.ecommerce.Service.OrderService;
import com.ecommerce.ecommerce.DTO.ShipmentSummaryDTO;
import com.ecommerce.ecommerce.util.Listings;
import com.ecommerce.ecommerce.util.ImageUrls;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import com.ecommerce.ecommerce.Repository.ProductRepository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class OrderServiceImpl implements OrderService {

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final ProductRepository productRepository;
    private final ShipmentRepository shipmentRepository;
    private final AddressRepository addressRepository;
    private final AuditService auditService;
    private final NotificationService notificationService;
    private final EntityManager entityManager;

    // One transaction: if any item fails, nothing (stock, order, cart) is changed.
    @Transactional
    @Override
    public OrderResponseDTO placeOrder(String email, Long addressId) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Cart cart = cartRepository.findByUser(user)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Cart not found"));

        if (cart.getCartItems().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cart is empty");
        }


        // Decide where it goes before touching any stock: a missing address must not cost anyone a unit.
        DeliveryAddressDTO destination = resolveDestination(user, addressId);

        Order order = new Order();
        order.setUser(user);
        order.setStatus("PLACED");
        order.setOrderDate(LocalDateTime.now());
        order.setShipName(destination.name());
        order.setShipPhone(destination.phone());
        order.setShipAddress(destination.address());
        order.setShipCity(destination.city());
        order.setShipPincode(destination.pincode());

        // Lock every product row until commit, so two buyers can't both take the last unit.
        cart.getCartItems().stream()
                .map(CartItem::getProduct)
                .sorted(Comparator.comparing(Product::getId))
                .distinct()
                .forEach(p -> entityManager.refresh(p, LockModeType.PESSIMISTIC_WRITE));

        List<OrderItem> orderItems = new ArrayList<>();
        // One shipment per seller: each merchant fulfils only their own products.
        Map<Long, Shipment> shipments = new LinkedHashMap<>();
        BigDecimal totalAmount = BigDecimal.ZERO;

        for (CartItem cartItem : cart.getCartItems()) {
            Product product = cartItem.getProduct();

            // Removed by the seller, or the seller is no longer approved: it can't be bought any more.
            if (!Listings.isVisible(product)) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        product.getName() + " is no longer available. Please remove it from your cart."
                );
            }

            if (cartItem.getQuantity() > product.getQuantity()) {
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        product.getQuantity() <= 0
                                ? product.getName() + " is out of stock"
                                : "Only " + product.getQuantity() + " of "
                                + product.getName() + " left in stock"
                );
            }

            product.setQuantity(
                    product.getQuantity()
                            - cartItem.getQuantity()
            );
            productRepository.save(product);

            final User seller = product.getOwner();
            Shipment shipment = shipments.computeIfAbsent(
                    seller == null ? 0L : seller.getId(),
                    key -> Shipment.builder()
                            .order(order)
                            .seller(seller)
                            .status("PLACED")
                            .build());

            OrderItem orderItem = new OrderItem();
            orderItem.setOrder(order);
            orderItem.setShipment(shipment);
            orderItem.setProduct(product);
            orderItem.setQuantity(cartItem.getQuantity());
            orderItem.setSize(cartItem.getSize());
            shipment.getItems().add(orderItem);

            BigDecimal price = product.getPrice();
            orderItem.setPrice(price);

            totalAmount = totalAmount.add(
                    price.multiply(
                            BigDecimal.valueOf(
                                    cartItem.getQuantity()
                            )
                    )
            );

            orderItems.add(orderItem);
        }

        order.setOrderItems(orderItems);
        order.setShipments(new ArrayList<>(shipments.values()));
        order.setTotalAmount(totalAmount);

        Order savedOrder = orderRepository.save(order);

        cartItemRepository.deleteAll(cart.getCartItems());
        cart.getCartItems().clear();
        cartRepository.save(cart);

        int totalItems = orderItems.stream().mapToInt(OrderItem::getQuantity).sum();
        auditService.log(email, "ORDER_PLACED", "ORDER", savedOrder.getId(),
                "Order #" + savedOrder.getId() + " · " + totalItems + " item(s) · " + totalAmount.stripTrailingZeros().toPlainString());

        // Tell each seller about their part of the order.
        for (Shipment shipment : savedOrder.getShipments()) {
            int count = shipment.getItems().stream().mapToInt(OrderItem::getQuantity).sum();
            BigDecimal worth = shipment.getItems().stream()
                    .map(i -> i.getPrice().multiply(BigDecimal.valueOf(i.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            notificationService.notify(shipment.getSeller(), "NEW_ORDER",
                    "New order #" + savedOrder.getId(),
                    count + " item(s) worth ₹" + worth.setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
                            + " from " + user.getName(),
                    savedOrder.getId());
        }

        return toResponse(savedOrder, email);
    }

    @Override
    public OrderResponseDTO getOrderById(Long orderId, String email) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));

        if (!order.getUser().getEmail().equals(email)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You cannot access another user's order"
            );
        }

        return toResponse(order, order.getUser().getEmail());
    }

    @Override
    public List<OrderResponseDTO> getOrdersByUser(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        return orderRepository.findByUserOrderByIdDesc(user)
                .stream()
                .map(order -> toResponse(order, email))
                .toList();
    }

    @Transactional
    @Override
    public OrderResponseDTO cancelOrder(
            Long orderId,
            String email
    ) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));

        if (!order.getUser().getEmail().equals(email)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You cannot cancel another user's order"
            );
        }

        if ("CANCELLED".equals(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order already cancelled");
        }

        // Lock the order so a double-tap can't restore the stock twice, then lock the products.
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        if ("CANCELLED".equals(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order already cancelled");
        }
        if (!"PLACED".equals(order.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "This order has already been shipped and can no longer be cancelled"
            );
        }

        lockProducts(order.getOrderItems());

        // Cancel every part that is still open. A part a merchant already cancelled was restocked then,
        // so it must not be restocked again.
        if (order.getShipments() == null || order.getShipments().isEmpty()) {
            // Safety net for an order that somehow has no shipments: restock everything once.
            restock(order.getOrderItems());
            order.setStatus("CANCELLED");
        } else {
            for (Shipment shipment : order.getShipments()) {
                if (!"CANCELLED".equals(shipment.getStatus())) {
                    restock(shipment.getItems());
                    shipment.setStatus("CANCELLED");
                    notificationService.notify(shipment.getSeller(), "ORDER_CANCELLED",
                            "Order #" + order.getId() + " cancelled",
                            order.getUser().getName() + " cancelled the order. The items are back in stock.",
                            order.getId());
                }
            }
            refreshOrderStatus(order);
        }
        auditService.log(email, "ORDER_CANCELLED", "ORDER", order.getId(),
                "Order #" + order.getId() + " cancelled by the customer");
        Order savedOrder = orderRepository.save(order);

        return toResponse(savedOrder, savedOrder.getUser().getEmail());
    }

    @Override
    public List<MerchantOrderResponseDTO> getOrdersForMerchant(String merchantEmail) {
        return shipmentRepository.findBySellerEmailOrderByOrderIdDesc(merchantEmail)
                .stream()
                .map(this::toMerchantResponse)
                .toList();
    }

    @Transactional
    @Override
    public MerchantOrderResponseDTO updateStatus(Long orderId, String status, String merchantEmail) {
        String next = status == null ? "" : status.trim().toUpperCase();

        // A merchant can only act on their own part of an order; for anyone else it simply doesn't exist.
        Shipment shipment = shipmentRepository.findByOrderIdAndSellerEmail(orderId, merchantEmail)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
        Order order = shipment.getOrder();

        // Lock the order (the customer's cancel locks it too), then re-read this shipment's state.
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(shipment);
        String current = shipment.getStatus();

        switch (next) {
            case "SHIPPED" -> {
                requireStatus(current, "PLACED", "Only a new order can be marked as shipped");
                shipment.setStatus("SHIPPED");
            }
            case "DELIVERED" -> {
                requireStatus(current, "SHIPPED", "Only a shipped order can be marked as delivered");
                shipment.setStatus("DELIVERED");
            }
            case "CANCELLED" -> {
                requireStatus(current, "PLACED", "Only an order that hasn't shipped can be cancelled");
                lockProducts(shipment.getItems());
                restock(shipment.getItems());
                shipment.setStatus("CANCELLED");
            }
            default -> throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Status must be SHIPPED, DELIVERED or CANCELLED"
            );
        }

        shipmentRepository.save(shipment);
        refreshOrderStatus(order);
        orderRepository.save(order);

        auditService.log(merchantEmail, "ORDER_STATUS_CHANGED", "ORDER", orderId,
                "Order #" + orderId + ": " + current + " → " + shipment.getStatus());

        // Tell the customer what happened to their items.
        // The customer knows their own order number (#15), not the shop-wide id (#40), so use that in the text.
        long customerOrderNo = orderRepository.countByUserAndIdLessThanEqual(order.getUser(), order.getId());
        String store = sellerLabel(shipment.getSeller());
        String title;
        String message;
        switch (shipment.getStatus()) {
            case "SHIPPED" -> {
                title = "Order #" + customerOrderNo + " shipped";
                message = store + " has shipped your items.";
            }
            case "DELIVERED" -> {
                title = "Order #" + customerOrderNo + " delivered";
                message = store + " marked your items as delivered.";
            }
            default -> {
                title = "Order #" + customerOrderNo + " cancelled by seller";
                message = store + " cancelled their part of your order. The items were not charged.";
            }
        }
        notificationService.notify(order.getUser(), "ORDER_UPDATE", title, message, orderId);

        return toMerchantResponse(shipment);
    }

    /** The address picked at checkout, or the default saved one, or (older accounts) the profile address. */
    private DeliveryAddressDTO resolveDestination(User user, Long addressId) {
        Address chosen = addressId != null
                ? addressRepository.findByIdAndUser(addressId, user).orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.BAD_REQUEST, "That delivery address isn't available. Please choose another."))
                : addressRepository.findFirstByUserAndDefaultAddressTrue(user).orElse(null);
        if (chosen != null) {
            return new DeliveryAddressDTO(chosen.getFullName(), chosen.getPhone(), chosen.getLine(), chosen.getCity(), chosen.getPincode());
        }
        if (user.getAddress() == null || user.getAddress().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please add a delivery address before placing your order.");
        }
        return new DeliveryAddressDTO(user.getName(), user.getPhone(), user.getAddress(), user.getCity(), user.getPincode());
    }

    private DeliveryAddressDTO deliveryOf(Order order) {
        if (order.getShipAddress() != null) {
            return new DeliveryAddressDTO(order.getShipName(), order.getShipPhone(), order.getShipAddress(), order.getShipCity(), order.getShipPincode());
        }
        User u = order.getUser();
        return u == null || u.getAddress() == null ? null
                : new DeliveryAddressDTO(u.getName(), u.getPhone(), u.getAddress(), u.getCity(), u.getPincode());
    }

    private String sellerLabel(User seller) {
        if (seller == null) {
            return "The seller";
        }
        return seller.getStoreName() != null && !seller.getStoreName().isBlank() ? seller.getStoreName() : seller.getName();
    }

    private void requireStatus(String current, String expected, String message) {
        if (!expected.equals(current)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        }
    }

    private void lockProducts(List<OrderItem> items) {
        items.stream()
                .map(OrderItem::getProduct)
                .sorted(Comparator.comparing(Product::getId))
                .distinct()
                .forEach(p -> entityManager.refresh(p, LockModeType.PESSIMISTIC_WRITE));
    }

    // Puts the items back in stock. Callers lock the products first.
    private void restock(List<OrderItem> items) {
        for (OrderItem orderItem : items) {
            Product product = orderItem.getProduct();
            product.setQuantity(product.getQuantity() + orderItem.getQuantity());
            productRepository.save(product);
        }
    }

    /**
     * The customer sees one status for the whole order, worked out from the sellers' parts:
     * everything cancelled -> CANCELLED; everything left delivered -> DELIVERED;
     * anything shipped or delivered -> SHIPPED; otherwise PLACED.
     */
    private void refreshOrderStatus(Order order) {
        List<Shipment> all = order.getShipments();
        if (all == null || all.isEmpty()) {
            return;
        }
        List<Shipment> open = all.stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()))
                .toList();

        String status;
        if (open.isEmpty()) {
            status = "CANCELLED";
        } else if (open.stream().allMatch(s -> "DELIVERED".equals(s.getStatus()))) {
            status = "DELIVERED";
        } else if (open.stream().anyMatch(s -> "SHIPPED".equals(s.getStatus()) || "DELIVERED".equals(s.getStatus()))) {
            status = "SHIPPED";
        } else {
            status = "PLACED";
        }
        order.setStatus(status);
    }

    private OrderItemResponseDTO toItem(OrderItem item) {
        return new OrderItemResponseDTO(
                item.getProduct().getId(),
                item.getProduct().getName(),
                item.getProduct().getDescription(),
                item.getPrice(),
                item.getQuantity(),
                ImageUrls.hero(item.getProduct().getImageUrl(), item.getProduct().getImageUrls()),
                item.getSize()
        );
    }

    // What one merchant sees of an order: their own items and total, and their own status.
    private MerchantOrderResponseDTO toMerchantResponse(Shipment shipment) {
        Order order = shipment.getOrder();
        // Very old orders can have no customer attached: show them instead of failing the whole list.
        User customer = order.getUser();
        List<OrderItemResponseDTO> items = shipment.getItems().stream().map(this::toItem).toList();
        BigDecimal total = shipment.getItems().stream()
                .map(i -> i.getPrice().multiply(BigDecimal.valueOf(i.getQuantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new MerchantOrderResponseDTO(
                order.getId(),
                customer != null ? customer.getName() : "Unknown customer",
                customer != null ? customer.getEmail() : null,
                // The address chosen for this order; orders from before address books use the profile.
                order.getShipAddress() != null ? order.getShipPhone() : (customer != null ? customer.getPhone() : null),
                order.getShipAddress() != null ? order.getShipAddress() : (customer != null ? customer.getAddress() : null),
                order.getShipAddress() != null ? order.getShipCity() : (customer != null ? customer.getCity() : null),
                order.getShipAddress() != null ? order.getShipPincode() : (customer != null ? customer.getPincode() : null),
                // Old orders that have no items keep the total they were saved with.
                items.isEmpty() ? order.getTotalAmount() : total,
                shipment.getStatus(),
                items,
                order.getOrderDate(),
                order.getShipAddress() != null ? order.getShipName() : (customer != null ? customer.getName() : null)
        );
    }

    private OrderResponseDTO toResponse(Order order, String email) {
        List<OrderItemResponseDTO> items = order.getOrderItems()
                .stream()
                .map(this::toItem)
                .toList();

        long orderNumber = orderRepository
                .countByUserAndIdLessThanEqual(order.getUser(), order.getId());

        List<ShipmentSummaryDTO> shipments = order.getShipments() == null ? List.of() : order.getShipments().stream()
                .map(s -> new ShipmentSummaryDTO(
                        sellerLabel(s.getSeller()),
                        s.getStatus(),
                        s.getItems().stream().mapToInt(OrderItem::getQuantity).sum()))
                .toList();

        return new OrderResponseDTO(
                order.getId(),
                orderNumber,
                email,
                order.getTotalAmount(),
                order.getStatus(),
                items,
                order.getOrderDate(),
                shipments,
                deliveryOf(order)
        );
    }
}
