package com.spacenow.repository;

import com.spacenow.domain.ResourceEntity;
import com.spacenow.domain.ResourceType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ResourceRepository extends JpaRepository<ResourceEntity, UUID> {
    List<ResourceEntity> findByVenueIdOrderByCodeAsc(UUID venueId);
    List<ResourceEntity> findByVenueIdAndResourceTypeOrderByCodeAsc(UUID venueId, ResourceType resourceType);

    @Lock(LockModeType.OPTIMISTIC_FORCE_INCREMENT)
    @Query("SELECT r FROM ResourceEntity r WHERE r.id = :id")
    Optional<ResourceEntity> findByIdWithOptimisticLock(@Param("id") UUID id);
}
