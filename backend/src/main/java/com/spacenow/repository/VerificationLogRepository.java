package com.spacenow.repository;

import com.spacenow.domain.VerificationLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface VerificationLogRepository extends JpaRepository<VerificationLogEntity, UUID> {
    List<VerificationLogEntity> findTop50ByOrderByCreatedAtDesc();
}
