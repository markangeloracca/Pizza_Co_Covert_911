package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.model.MenuCatalogResponse;
import com.pizzaco.orderservice.model.MenuCatalogResponse.MenuOption;
import com.pizzaco.orderservice.model.MenuCatalogResponse.PizzaMenuItem;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * Provides the public Pizza Co. catalog matching the exact item codes in pizza_co_menu.md.
 * Contains only ordinary pizza store IDs, names, descriptions, and prices — never covert meanings.
 */
@Service
public class MenuService implements MenuCatalogOperations {

    private static final MenuCatalogResponse CATALOG = new MenuCatalogResponse(
        List.of(
            new PizzaMenuItem(
                "CHEESE_CLASSIC",
                "Cheese Classic",
                "Signature golden mozzarella over rich vine-ripened tomato sauce.",
                new BigDecimal("13.99")
            ),
            new PizzaMenuItem(
                "PEPPERONI_FEAST",
                "Pepperoni Feast",
                "Double layer of crispy cupped pepperoni and whole-milk mozzarella.",
                new BigDecimal("15.99")
            ),
            new PizzaMenuItem(
                "SUPREME_SPECIAL",
                "Supreme Special",
                "House specialty loaded with pepperoni, Italian sausage, peppers, and onions.",
                new BigDecimal("17.99")
            ),
            new PizzaMenuItem(
                "VEGGIE_DELIGHT",
                "Veggie Delight",
                "Fresh bell peppers, mushrooms, red onions, black olives, and Roma tomatoes.",
                new BigDecimal("15.49")
            )
        ),
        List.of(
            new MenuOption("PERSONAL", "Personal (10\")", new BigDecimal("0.00")),
            new MenuOption("MEDIUM", "Medium (12\")", new BigDecimal("3.00")),
            new MenuOption("LARGE", "Large (14\")", new BigDecimal("5.00"))
        ),
        List.of(
            new MenuOption("THIN", "Thin Crust", new BigDecimal("0.00")),
            new MenuOption("REGULAR", "Regular Hand-Tossed", new BigDecimal("0.00")),
            new MenuOption("STUFFED", "Stuffed Crust", new BigDecimal("2.50"))
        ),
        List.of(
            new MenuOption("DIP_CREAMY_GARLIC", "Creamy Garlic Dip", new BigDecimal("1.49")),
            new MenuOption("DIP_RANCH", "Ranch Dip", new BigDecimal("1.49")),
            new MenuOption("BEV_SPRITE_2L", "2L Sprite", new BigDecimal("3.99")),
            new MenuOption("BEV_COKE_2L", "2L Coca-Cola", new BigDecimal("3.99")),
            new MenuOption("EXTRA_NAPKINS", "Extra Napkins", new BigDecimal("0.00"))
        ),
        List.of(
            new MenuOption("VEGGIES", "Veggies Topping", new BigDecimal("1.50"))
        ),
        List.of(
            new MenuOption("KETCHUP", "Ketchup Packet", new BigDecimal("0.00"))
        )
    );

    @Override
    public MenuCatalogResponse getMenuCatalog() {
        return CATALOG;
    }
}
