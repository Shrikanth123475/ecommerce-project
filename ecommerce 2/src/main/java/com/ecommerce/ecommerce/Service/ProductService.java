package com.ecommerce.ecommerce.Service;

import com.ecommerce.ecommerce.DTO.ProductDTO;

import java.math.BigDecimal;
import java.util.List;

public interface ProductService {

    ProductDTO createProduct(ProductDTO productDTO, String ownerEmail);

    /** Merchant only: just the products this merchant owns. */
    List<ProductDTO> getProductsOwnedBy(String ownerEmail);

    List<ProductDTO> getAllProducts();
    List<String> getAllCategories();

    List<String> getAllBrands();
    ProductDTO getProductById(Long id);

    ProductDTO updateProduct(Long id, ProductDTO productDTO, String ownerEmail);

    void deleteProduct(Long id, String ownerEmail);
    List<ProductDTO> filterProducts(
            String category,
            String brand,
            BigDecimal maxPrice,
            String sort,
            String search
    );
}