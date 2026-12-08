package com.clothing.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.Size;

/** Optional note attached to an admin approve/reject decision ("reason" accepted for older clients). */
public record ReturnDecisionRequest(
    @JsonAlias("reason")
    @Size(max = 1000, message = "Note must be at most 1000 characters") String note
) {}
