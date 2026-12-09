package com.ecommerce.ecommerce.ServiceImpl;

import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import com.ecommerce.ecommerce.DTO.ProductDTO;
import com.ecommerce.ecommerce.Entity.Product;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.ProductRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import com.ecommerce.ecommerce.Service.ProductService;
import com.ecommerce.ecommerce.util.ImageUrls;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ProductServiceImpl implements ProductService {

    private final ProductRepository productRepository;
    private final UserRepository userRepository;

    @Override
    public ProductDTO createProduct(ProductDTO productDTO, String ownerEmail) {

        User owner = userRepository.findByEmail(ownerEmail)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        Product product = Product.builder()
                .name(productDTO.getName())
                .description(productDTO.getDescription())
                .price(productDTO.getPrice())
                .quantity(productDTO.getQuantity())
                .imageUrl(productDTO.getImageUrl())
                .category(productDTO.getCategory())
                .brand(productDTO.getBrand())

                .seller(productDTO.getSeller())
                .distributor(productDTO.getDistributor())
                .warranty(productDTO.getWarranty())
                .specifications(
                        productDTO.getSpecifications()
                )
                .mrp(productDTO.getMrp())
                .imageUrls(ImageUrls.join(productDTO.getImages(), "|"))
                .sizes(ImageUrls.join(productDTO.getSizes(), ","))
                .sizeChart(productDTO.getSizeChart())
                .offers(ImageUrls.join(productDTO.getOffers(), ","))
                .owner(owner)

                .build();

        product = productRepository.save(product);

        return mapToDTO(product);
    }

    @Override
    public List<ProductDTO> getAllProducts() {

        return productRepository.findAll()
                .stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    @Override
    public ProductDTO getProductById(Long id) {

        Product product = productRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));

        return mapToDTO(product);
    }

    @Override
    public ProductDTO updateProduct(
            Long id,
            ProductDTO productDTO,
            String ownerEmail
    ) {

        Product product = productRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));

        requireOwner(product, ownerEmail);

        product.setName(productDTO.getName());
        product.setDescription(productDTO.getDescription());
        product.setPrice(productDTO.getPrice());
        product.setQuantity(productDTO.getQuantity());
        product.setImageUrl(productDTO.getImageUrl());
        product.setCategory(productDTO.getCategory());
        product.setBrand(productDTO.getBrand());
        product.setSeller(
                productDTO.getSeller()
        );

        product.setDistributor(
                productDTO.getDistributor()
        );

        product.setWarranty(
                productDTO.getWarranty()
        );

        product.setSpecifications(
                productDTO.getSpecifications()
        );
        product.setMrp(productDTO.getMrp());
        product.setImageUrls(ImageUrls.join(productDTO.getImages(), "|"));
        product.setSizes(ImageUrls.join(productDTO.getSizes(), ","));
        product.setSizeChart(productDTO.getSizeChart());
        product.setOffers(ImageUrls.join(productDTO.getOffers(), ","));
        product = productRepository.save(product);

        return mapToDTO(product);
    }

    @Override
    public void deleteProduct(Long id, String ownerEmail) {

        Product product = productRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));

        requireOwner(product, ownerEmail);

        productRepository.delete(product);
    }

    @Override
    public List<ProductDTO> getProductsOwnedBy(String ownerEmail) {

        return productRepository.findByOwnerEmailOrderByIdAsc(ownerEmail)
                .stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    // A merchant may only change their own products. Products with no owner can't be changed by anyone.
    private void requireOwner(Product product, String ownerEmail) {
        User owner = product.getOwner();
        if (owner == null || !owner.getEmail().equals(ownerEmail)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You can only change your own products"
            );
        }
    }

    @Override
    public List<String> getAllCategories() {

        return productRepository.findAllCategories();
    }

    @Override
    public List<String> getAllBrands() {

        return productRepository.findAllBrands();
    }

    @Override
    public List<ProductDTO> filterProducts(
            String category,
            String brand,
            BigDecimal maxPrice,
            String sort,
            String search
    ) {

        List<Product> products =
                productRepository.findAll();

        List<Product> filteredProducts =
                products.stream()

                        .filter(product ->
                                category == null ||
                                        category.isBlank() ||
                                        (
                                                product.getCategory() != null &&
                                                        product.getCategory()
                                                                .equalsIgnoreCase(category)
                                        )
                        )

                        .filter(product ->
                                brand == null ||
                                        brand.isBlank() ||
                                        (
                                                product.getBrand() != null &&
                                                        product.getBrand()
                                                                .equalsIgnoreCase(brand)
                                        )
                        )

                        .filter(product ->
                                maxPrice == null ||
                                        (
                                                product.getPrice() != null &&
                                                        product.getPrice()
                                                                .compareTo(maxPrice) <= 0
                                        )
                        )

                        .filter(product ->
                                search == null ||
                                        search.isBlank() ||
                                        (
                                                product.getName() != null &&
                                                        product.getName()
                                                                .toLowerCase()
                                                                .contains(
                                                                        search.toLowerCase()
                                                                )
                                        )
                        )

                        .collect(Collectors.toList());

        if (sort != null) {

            switch (sort) {

                case "priceLow":

                    filteredProducts.sort(
                            Comparator.comparing(
                                    Product::getPrice,
                                    Comparator.nullsLast(
                                            Comparator.naturalOrder()
                                    )
                            )
                    );
                    break;

                case "priceHigh":

                    filteredProducts.sort(
                            Comparator.comparing(
                                    Product::getPrice,
                                    Comparator.nullsLast(
                                            Comparator.reverseOrder()
                                    )
                            )
                    );
                    break;

                case "newest":

                    filteredProducts.sort(
                            Comparator.comparing(
                                    Product::getId
                            ).reversed()
                    );
                    break;

                case "stock":

                    filteredProducts.sort(
                            Comparator.comparing(
                                    Product::getQuantity,
                                    Comparator.nullsLast(
                                            Comparator.reverseOrder()
                                    )
                            )
                    );
                    break;

                case "featured":
                default:
                    break;
            }
        }

        return filteredProducts.stream()
                .map(this::mapToDTO)
                .collect(Collectors.toList());
    }

    private List<String> galleryOf(Product product) {
        List<String> gallery = ImageUrls.splitAbsolute(product.getImageUrls());
        if (gallery.isEmpty() && product.getImageUrl() != null && !product.getImageUrl().isBlank()) {
            return List.of(ImageUrls.absolute(product.getImageUrl()));
        }
        return gallery;
    }

    private ProductDTO mapToDTO(Product product) {

        return ProductDTO.builder()
                .id(product.getId())
                .name(product.getName())
                .description(
                        product.getDescription()
                )
                .price(product.getPrice())
                .quantity(
                        product.getQuantity()
                )
                .imageUrl(
                        ImageUrls.hero(product.getImageUrl(), product.getImageUrls())
                )
                .images(galleryOf(product))
                .mrp(product.getMrp())
                .sizes(ImageUrls.split(product.getSizes(), ","))
                .sizeChart(product.getSizeChart())
                .offers(ImageUrls.split(product.getOffers(), ","))
                .category(
                        product.getCategory()
                )
                .brand(
                        product.getBrand()
                )

                .seller(
                        product.getSeller()
                )

                .distributor(
                        product.getDistributor()
                )

                .warranty(
                        product.getWarranty()
                )

                .specifications(
                        product.getSpecifications()
                )

                .build();
    }

}