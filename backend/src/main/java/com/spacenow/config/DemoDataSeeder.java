package com.spacenow.config;

import com.spacenow.domain.Role;
import com.spacenow.domain.UserEntity;
import com.spacenow.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DemoDataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DemoDataSeeder(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedUser("Admin Sarah", "admin@parknow.com", "+91-9000000001", "admin123", Role.ADMIN);
        seedUser("Marcus Staff", "marcus@parknow.com", "+91-9000000002", "staff123", Role.STAFF);
        seedUser("John Driver", "john@gmail.com", "+91-9000000004", "user123", Role.USER);
    }

    private void seedUser(String name, String email, String phone, String rawPassword, Role role) {
        if (userRepository.existsByEmailIgnoreCase(email)) {
            return;
        }
        UserEntity user = new UserEntity();
        user.setFullName(name);
        user.setEmail(email);
        user.setPhone(phone);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setRole(role);
        user.setStatus("ACTIVE");
        userRepository.save(user);
    }
}
