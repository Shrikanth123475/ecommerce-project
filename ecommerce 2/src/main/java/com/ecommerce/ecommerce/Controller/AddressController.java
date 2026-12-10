package com.ecommerce.ecommerce.Controller;

import com.ecommerce.ecommerce.DTO.AddressDTO;
import com.ecommerce.ecommerce.ServiceImpl.AddressService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;

// Any signed-in user; everything is scoped to the caller's own address book.
@RestController
@RequestMapping("/api/addresses")
@RequiredArgsConstructor
public class AddressController {

    private final AddressService addressService;

    @GetMapping
    public List<AddressDTO> list(Principal principal) {
        return addressService.list(principal.getName());
    }

    @PostMapping
    public AddressDTO create(@RequestBody AddressDTO body, Principal principal) {
        return addressService.create(principal.getName(), body);
    }

    @PutMapping("/{id}")
    public AddressDTO update(@PathVariable Long id, @RequestBody AddressDTO body, Principal principal) {
        return addressService.update(principal.getName(), id, body);
    }

    @PutMapping("/{id}/default")
    public AddressDTO makeDefault(@PathVariable Long id, Principal principal) {
        return addressService.setDefault(principal.getName(), id);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id, Principal principal) {
        addressService.delete(principal.getName(), id);
    }
}
