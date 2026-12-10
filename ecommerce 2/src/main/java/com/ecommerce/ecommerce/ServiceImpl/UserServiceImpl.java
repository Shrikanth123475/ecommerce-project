package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.AuthResponseDTO;
import com.ecommerce.ecommerce.DTO.LoginDTO;
import com.ecommerce.ecommerce.DTO.UserDTO;
import com.ecommerce.ecommerce.DTO.UserResponseDTO;
import com.ecommerce.ecommerce.Entity.Address;
import com.ecommerce.ecommerce.Entity.Cart;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.AddressRepository;
import com.ecommerce.ecommerce.Repository.CartRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import com.ecommerce.ecommerce.Service.AuditService;
import com.ecommerce.ecommerce.Service.JwtService;
import com.ecommerce.ecommerce.Service.UserService;
import com.ecommerce.ecommerce.util.SellerStatus;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserServiceImpl implements UserService {
private final UserRepository userRepository;
private final CartRepository cartRepository;
private final JwtService jwtService;
private final PasswordEncoder passwordEncoder;
private final AuditService auditService;
private final AddressRepository addressRepository;

public UserServiceImpl (
        UserRepository userRepository,
        CartRepository cartRepository,
        JwtService jwtService,
        PasswordEncoder passwordEncoder,
        AuditService auditService,
        AddressRepository addressRepository
){
    this.userRepository=userRepository;
    this.cartRepository=cartRepository;
    this.jwtService=jwtService;
    this.passwordEncoder=passwordEncoder;
    this.auditService=auditService;
    this.addressRepository=addressRepository;

}

@Override
    public UserResponseDTO register(UserDTO userDTO){
    return toResponse(createUser(userDTO, null, null, null));
}

@Override
    public UserResponseDTO registerSeller(UserDTO userDTO){
    if (isBlank(userDTO.getName())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Your name is required");
    }
    if (isBlank(userDTO.getEmail())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is required");
    }
    if (isBlank(userDTO.getStoreName())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Store name is required");
    }
    // The role can only be set here, never from the request, and the account stays PENDING until approved.
    User seller = createUser(userDTO, "MERCHANT", SellerStatus.PENDING, userDTO.getStoreName().trim());
    seller.setPhone(userDTO.getPhone());
    seller.setCity(userDTO.getCity());
    seller = userRepository.save(seller);
    auditService.log(seller.getEmail(), "SELLER_APPLIED", "SELLER", seller.getId(),
            seller.getStoreName() + " (" + seller.getEmail() + ")");
    return toResponse(seller);
}

// Shared by customer and seller sign-up: checks, password hashing, the account and its cart.
private User createUser(UserDTO userDTO, String role, String sellerStatus, String storeName) {
    if (isBlank(userDTO.getEmail())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is required");
    }
    if(userRepository.existsByEmail(userDTO.getEmail())){
        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Email already exists"
        );
    }
    String password = userDTO.getPassword();
    if (password == null || password.isBlank()) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is required");
    }
    // BCrypt only uses the first 72 bytes, so refuse longer ones instead of silently cutting them.
    if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password is too long (max 72 characters)");
    }
    User user = new User();

    user.setName(userDTO.getName());
    user.setEmail(userDTO.getEmail().trim().toLowerCase());
    user.setPassword(passwordEncoder.encode(password));
    user.setAddress(userDTO.getAddress());
    user.setRole(role);
    user.setSellerStatus(sellerStatus);
    user.setStoreName(storeName);

    User savedUser = userRepository.save(user);

    Cart cart = new Cart();
    cart.setUser(savedUser);
    savedUser.setCart(cart);
    cartRepository.save(cart);

    // A customer who gives an address when signing up starts with it saved as their default.
    if (role == null && userDTO.getAddress() != null && !userDTO.getAddress().isBlank()) {
        Address address = new Address();
        address.setUser(savedUser);
        address.setLabel("Home");
        address.setFullName(savedUser.getName());
        address.setPhone(userDTO.getPhone());
        address.setLine(userDTO.getAddress().trim());
        address.setCity(userDTO.getCity());
        address.setPincode(userDTO.getPincode());
        address.setDefaultAddress(true);
        address.setCreatedAt(java.time.LocalDateTime.now());
        addressRepository.save(address);
    }
    return savedUser;
}

private static boolean isBlank(String value) {
    return value == null || value.isBlank();
}
@Override
    public AuthResponseDTO login (LoginDTO loginDTO){


    // Older data can hold two accounts that differ only by email case: sign in to the one whose password matches.
    String rawPassword = loginDTO.getPassword();
    User user = (rawPassword == null || loginDTO.getEmail() == null) ? null
            : userRepository.findAllByEmailIgnoreCase(loginDTO.getEmail()).stream()
                .filter(u -> passwordEncoder.matches(rawPassword, u.getPassword()))
                .findFirst().orElse(null);

    if (user == null) {
        throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED,
                "Invalid email or password"
        );
    }
    String token = jwtService.generateToken(
            user.getEmail()
    );


    return new AuthResponseDTO(token);



}
    @Override
    public UserResponseDTO updateProfile(
            String email,
            UserDTO userDTO) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        user.setName(userDTO.getName());
        user.setAddress(userDTO.getAddress());
        user.setPhone(userDTO.getPhone());
        user.setGender(userDTO.getGender());
        user.setDateOfBirth(userDTO.getDateOfBirth());
        user.setCity(userDTO.getCity());
        user.setPincode(userDTO.getPincode());

        user = userRepository.save(user);

        return toResponse(user);
    }

@Override
    public void deleteUserByEmail(String email){


User user = userRepository.findByEmail(email)
                .orElseThrow(() ->new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));



    userRepository.delete(user);
}

    @Override
    public UserResponseDTO getProfile(
            String email
    ) {

        User user = userRepository.findByEmail(email)
                .orElseThrow(() ->
                        new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        return toResponse(user);
    }



    private UserResponseDTO toResponse(User user) {
        return UserResponseDTO.builder()
                .id(user.getId())
                .name(user.getName())
                .email(user.getEmail())
                .address(user.getAddress())
                .phone(user.getPhone())
                .gender(user.getGender())
                .dateOfBirth(user.getDateOfBirth())
                .city(user.getCity())
                .pincode(user.getPincode())
                .role("ADMIN".equals(user.getRole()) ? "ADMIN"
                        : "MERCHANT".equals(user.getRole()) ? "MERCHANT" : "CUSTOMER")
                .storeName(user.getStoreName())
                .sellerStatus(SellerStatus.effective(user))
                .build();
    }
}
