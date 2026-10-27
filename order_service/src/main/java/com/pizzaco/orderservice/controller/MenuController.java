package com.pizzaco.orderservice.controller;

import com.pizzaco.orderservice.model.MenuCatalogResponse;
import com.pizzaco.orderservice.service.MenuCatalogOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/menu")
@Tag(name = "1. Menu Catalog", description = "Public Pizza Co. menu items, sizes, crusts, add-ons, and extras")
public class MenuController {

    private final MenuCatalogOperations menuCatalogOperations;

    public MenuController(MenuCatalogOperations menuCatalogOperations) {
        this.menuCatalogOperations = menuCatalogOperations;
    }

    @GetMapping
    @Operation(
        summary = "Get full Pizza Co. menu catalog",
        description = "Returns all available pizzas, sizes, crusts, dips, drinks, toppings, and extras."
    )
    public MenuCatalogResponse getMenu() {
        return menuCatalogOperations.getMenuCatalog();
    }
}
