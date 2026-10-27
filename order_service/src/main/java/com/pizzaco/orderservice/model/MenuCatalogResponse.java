package com.pizzaco.orderservice.model;

import java.math.BigDecimal;
import java.util.List;

public record MenuCatalogResponse(
    List<PizzaMenuItem> pizzas,
    List<MenuOption> sizes,
    List<MenuOption> crusts,
    List<MenuOption> addOns,
    List<MenuOption> itemAddOns,
    List<MenuOption> itemExtras
) {
    public record PizzaMenuItem(
        String productId,
        String name,
        String description,
        BigDecimal basePrice
    ) {}

    public record MenuOption(
        String code,
        String name,
        BigDecimal price
    ) {}
}
