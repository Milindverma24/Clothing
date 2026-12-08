package com.clothing.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateOrderStatusRequest(
    @NotBlank(message = "Status is required") @Size(max = 40) String status
) {}
