package org.springframework.web.context.request.async;

/**
 * Test-only access to DeferredResult's timeout handling, which Spring otherwise only triggers
 * from inside a servlet container. Lives in Spring's package because the hook is package-private.
 */
public final class DeferredResultTimeouts {

    private DeferredResultTimeouts() {}

    public static void expire(DeferredResult<?> result) throws Exception {
        result.getLifecycleInterceptor().handleTimeout(null, null);
    }
}
