package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.ProductDTO;
import com.ecommerce.ecommerce.Service.ProductService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

// Merchant only (see SecurityConfig). Kept off /api/products because GET there is public.
@RestController
@RequestMapping("/api/merchant/products")
@RequiredArgsConstructor
public class MerchantProductController {

    private final ProductService productService;

    // Just the products the logged-in merchant owns.
    @GetMapping
    public List<ProductDTO> getMyProducts(Principal principal) {
        return productService.getProductsOwnedBy(principal.getName());
    }
}
