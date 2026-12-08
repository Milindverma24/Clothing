package com.clothing.service;

import com.clothing.dto.GoogleAuthRequest;
import com.clothing.entity.User;
import com.clothing.exception.ApiException;
import com.clothing.repository.SecurityAuditLogRepository;
import com.clothing.repository.UserAuthProviderRepository;
import com.clothing.repository.UserNotificationRepository;
import com.clothing.repository.UserRepository;
import com.clothing.security.JwtTokenProvider;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** A deactivated account must stay signed out whichever sign-in method is used. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private UserAuthProviderRepository authProviderRepository;
    @Mock private SecurityAuditLogRepository auditLogRepository;
    @Mock private UserNotificationRepository notificationRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtTokenProvider jwtTokenProvider;
    @InjectMocks private AuthService authService;

    private GoogleAuthRequest googleRequest(String email) {
        GoogleAuthRequest request = new GoogleAuthRequest();
        request.setEmail(email);
        request.setGivenName("Test");
        return request;
    }

    private User existing(String status) {
        User user = new User();
        user.setId(7L);
        user.setEmail("shopper@example.com");
        user.setStatus(status);
        when(userRepository.findByEmailIgnoreCase("shopper@example.com")).thenReturn(Optional.of(user));
        return user;
    }

    @Test
    @DisplayName("Google sign-in is refused for a deactivated account and no token is issued")
    void googleSignInRefusedWhenDeactivated() {
        existing("DEACTIVATED");

        ApiException ex = assertThrows(ApiException.class,
            () -> authService.loginWithGoogle(googleRequest("shopper@example.com"), "127.0.0.1"));

        assertTrue(ex.getMessage().contains("deactivated"));
        verify(jwtTokenProvider, never()).generateToken(any(User.class));
        verify(authProviderRepository, never()).save(any());
    }

    @Test
    @DisplayName("Google sign-in is refused for a suspended account")
    void googleSignInRefusedWhenSuspended() {
        existing("SUSPENDED");

        assertThrows(ApiException.class,
            () -> authService.loginWithGoogle(googleRequest("shopper@example.com"), "127.0.0.1"));
        verify(jwtTokenProvider, never()).generateToken(any(User.class));
    }

    @Test
    @DisplayName("Google sign-in still works for an active account")
    void googleSignInWorksWhenActive() {
        User user = existing("ACTIVE");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(authProviderRepository.findByUserAndProvider(user, "GOOGLE")).thenReturn(Optional.empty());
        when(jwtTokenProvider.generateToken(user)).thenReturn("token");

        var response = authService.loginWithGoogle(googleRequest("shopper@example.com"), "127.0.0.1");

        assertEquals("token", response.getToken());
        verify(authProviderRepository).save(any());
    }
}
