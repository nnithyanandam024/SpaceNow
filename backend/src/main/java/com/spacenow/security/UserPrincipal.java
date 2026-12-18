package com.spacenow.security;

import com.spacenow.domain.Role;

import java.util.UUID;

public record UserPrincipal(UUID userId, String email, Role role) {
}
