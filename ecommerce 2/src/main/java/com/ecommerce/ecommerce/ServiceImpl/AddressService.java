package com.ecommerce.ecommerce.ServiceImpl;

import com.ecommerce.ecommerce.DTO.AddressDTO;
import com.ecommerce.ecommerce.Entity.Address;
import com.ecommerce.ecommerce.Entity.User;
import com.ecommerce.ecommerce.Repository.AddressRepository;
import com.ecommerce.ecommerce.Repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** A customer's address book: add, change, remove and choose the default delivery address. */
@Service
@RequiredArgsConstructor
public class AddressService {

    static final int MAX_ADDRESSES = 10;
    private static final Set<String> LABELS = Set.of("Home", "Work", "Other");
    private static final Pattern PHONE = Pattern.compile("^[6-9]\\d{9}$");
    private static final Pattern PINCODE = Pattern.compile("^\\d{6}$");

    private final AddressRepository addressRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<AddressDTO> list(String email) {
        return addressRepository.findByUserOrderByDefaultAddressDescIdDesc(user(email)).stream().map(AddressService::toDto).toList();
    }

    @Transactional
    public AddressDTO create(String email, AddressDTO in) {
        User user = user(email);
        if (addressRepository.countByUser(user) >= MAX_ADDRESSES) {
            throw bad("You can save up to " + MAX_ADDRESSES + " addresses. Remove one to add another.");
        }
        Address a = new Address();
        a.setUser(user);
        a.setCreatedAt(LocalDateTime.now());
        apply(a, in);
        // The first address is always the default; otherwise only when asked.
        boolean makeDefault = Boolean.TRUE.equals(in.isDefault()) || addressRepository.countByUser(user) == 0;
        if (makeDefault) clearDefault(user);
        a.setDefaultAddress(makeDefault);
        return toDto(addressRepository.save(a));
    }

    @Transactional
    public AddressDTO update(String email, Long id, AddressDTO in) {
        User user = user(email);
        Address a = owned(id, user);
        apply(a, in);
        if (Boolean.TRUE.equals(in.isDefault()) && !a.isDefaultAddress()) {
            clearDefault(user);
            a.setDefaultAddress(true);
        }
        return toDto(addressRepository.save(a));
    }

    @Transactional
    public AddressDTO setDefault(String email, Long id) {
        User user = user(email);
        Address a = owned(id, user);
        if (!a.isDefaultAddress()) {
            clearDefault(user);
            a.setDefaultAddress(true);
            addressRepository.save(a);
        }
        return toDto(a);
    }

    /** Orders keep their own copy of the address, so removing one here never changes a past order. */
    @Transactional
    public void delete(String email, Long id) {
        User user = user(email);
        Address a = owned(id, user);
        boolean wasDefault = a.isDefaultAddress();
        addressRepository.delete(a);
        addressRepository.flush();
        if (wasDefault) {
            // Don't leave the customer without a default: promote the newest one that is left.
            addressRepository.findByUserOrderByDefaultAddressDescIdDesc(user).stream().findFirst().ifPresent(next -> {
                next.setDefaultAddress(true);
                addressRepository.save(next);
            });
        }
    }

    // ---- helpers ----

    private void apply(Address a, AddressDTO in) {
        String name = clean(in.fullName());
        String phone = clean(in.phone());
        String line = clean(in.line());
        String city = clean(in.city());
        String pincode = clean(in.pincode());
        String label = clean(in.label());

        if (name.isEmpty()) throw bad("Enter the receiver's name");
        if (name.length() > 100) throw bad("The name is too long");
        if (!phone.isEmpty() && !PHONE.matcher(phone).matches()) throw bad("Enter a valid 10-digit mobile number, or leave it blank");
        if (line.isEmpty()) throw bad("Enter the house number, building and street");
        if (line.length() > 500) throw bad("The address is too long");
        if (city.isEmpty()) throw bad("Enter the city");
        if (city.length() > 100) throw bad("The city name is too long");
        if (!PINCODE.matcher(pincode).matches()) throw bad("Enter a valid 6-digit PIN code");
        if (!label.isEmpty() && !LABELS.contains(label)) throw bad("Label must be Home, Work or Other");

        a.setFullName(name);
        a.setPhone(phone);
        a.setLine(line);
        a.setCity(city);
        a.setPincode(pincode);
        a.setLabel(label.isEmpty() ? "Home" : label);
    }

    private void clearDefault(User user) {
        addressRepository.findFirstByUserAndDefaultAddressTrue(user).ifPresent(old -> {
            old.setDefaultAddress(false);
            addressRepository.saveAndFlush(old);
        });
    }

    private Address owned(Long id, User user) {
        return addressRepository.findByIdAndUser(id, user).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Address not found"));
    }

    private User user(String email) {
        return userRepository.findByEmail(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim().replaceAll("\\s+", " ");
    }

    private static ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    static AddressDTO toDto(Address a) {
        return new AddressDTO(a.getId(), a.getLabel(), a.getFullName(), a.getPhone(), a.getLine(), a.getCity(), a.getPincode(), a.isDefaultAddress());
    }
}
