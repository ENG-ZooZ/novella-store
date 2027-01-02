INSERT INTO settings (setting_key, setting_value) VALUES
('store_name','NOVELLA'),('currency_code','USD'),('shipping_fee','15'),
('free_shipping_threshold','600'),('online_card_enabled','false'),('cod_enabled','true'),
('whatsapp_number','')
ON CONFLICT (setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value;

INSERT INTO brands (id, name, slug) VALUES (1,'NOVELLA','novella')
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name;

INSERT INTO categories (id, name, slug, description, image, status) VALUES
(1,'Men Summer','men-summer','Sunlit summer fragrances','/src/assets/images/summer.jpeg',1),
(2,'Men Winter','men-winter','Warm winter fragrances','/src/assets/images/winter.jpeg',1),
(3,'Women','women','Women collection','/src/assets/images/ForHer.jpeg',1),
(4,'Unisex','unisex','All season unisex','/src/assets/images/AllSeason&Unisex.jpeg',1)
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name;

INSERT INTO storefront_collections
  (name, slug, gender, season, description, image_url, sort_order, is_active)
VALUES
  ('Men''s Summer','mens-summer','men','summer','Crisp Mediterranean bergamot, marine salt, and sunlit neroli compositions.','/src/assets/images/collection_mens_summer_1796703599349.jpg',1,1),
  ('Men''s Winter','mens-winter','men','winter','Smoked oud, charred cedarwood, black cardamom, and resinous amber.','/src/assets/images/collection_mens_winter_1796703599350.jpg',2,1),
  ('Men''s All Season','mens-all-season','men','all_season','Balanced signature woods and dry spices.','/src/assets/images/hero_novella_perfume_1796703599371.jpg',3,1),
  ('Women''s Collection','womens-collection','women',NULL,'Luminous Damask rose, Florentine iris, and skin-warm white musks.','/src/assets/images/collection_womens_1796703599655.jpg',4,1),
  ('Women''s All Season','womens-all-season','women','all_season','Effortless day-to-evening florals.','/src/assets/images/collection_all_season_1796703600533.jpg',5,1),
  ('All Season Signature','all-season','unisex','all_season','Architectural unisex extraits for every climate.','/src/assets/images/collection_all_season_1796703600533.jpg',6,1)
ON CONFLICT (slug) DO UPDATE SET
  name=EXCLUDED.name,
  gender=EXCLUDED.gender,
  season=EXCLUDED.season,
  description=EXCLUDED.description,
  image_url=EXCLUDED.image_url,
  sort_order=EXCLUDED.sort_order,
  is_active=EXCLUDED.is_active;

INSERT INTO products (id, brand_id, category_id, name, slug, description, gender, season, fragrance_family, top_notes, heart_notes, base_notes, is_featured, is_new, is_best_seller, status, sales_count) VALUES
(1,1,1,'Mediterranean Bloom','mediterranean-bloom','Sunlit bergamot and marine salt.','men','summer','Citrus Aromatic','Bergamot, Sea Salt','Neroli, Jasmine','Cedarwood, Musk',1,1,1,'active',12),
(2,1,2,'Smoked Oud','smoked-oud','Charred cedar and resinous amber.','men','winter','Woody Amber','Black Cardamom','Smoked Oud, Rose','Amber, Leather',1,1,1,'active',9),
(3,1,3,'Damask Rose','damask-rose','Luminous rose and white musk.','women','all-season','Floral Musk','Pink Pepper','Damask Rose, Iris','White Musk, Sandalwood',1,1,0,'active',7),
(4,1,4,'All Season Signature','all-season-signature','Architectural unisex extrait.','unisex','all-season','Woody Spicy','Saffron, Cardamom','Iris, Vetiver','Oud, Amber',1,1,1,'active',15)
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name;

INSERT INTO product_variants (id, product_id, size_ml, sku, price, sale_price, stock_quantity, status) VALUES
(1,1,30,'NOV-MB-30ML',95,NULL,20,'active'),
(2,1,50,'NOV-MB-50ML',145,130,18,'active'),
(3,1,100,'NOV-MB-100ML',220,NULL,10,'active'),
(4,2,30,'NOV-SO-30ML',105,NULL,16,'active'),
(5,2,50,'NOV-SO-50ML',165,NULL,14,'active'),
(6,2,100,'NOV-SO-100ML',250,230,8,'active'),
(7,3,30,'NOV-DR-30ML',100,NULL,21,'active'),
(8,3,50,'NOV-DR-50ML',155,NULL,17,'active'),
(9,3,100,'NOV-DR-100ML',235,NULL,9,'active'),
(10,4,30,'NOV-AS-30ML',110,NULL,22,'active'),
(11,4,50,'NOV-AS-50ML',175,NULL,20,'active'),
(12,4,100,'NOV-AS-100ML',265,245,12,'active')
ON CONFLICT (id) DO UPDATE SET price=EXCLUDED.price;

INSERT INTO product_images (id, product_id, image, alt_text, is_primary, sort_order) VALUES
(1,1,'/src/assets/images/summer.jpeg','Mediterranean Bloom',1,0),
(2,2,'/src/assets/images/winter.jpeg','Smoked Oud',1,0),
(3,3,'/src/assets/images/ForHer.jpeg','Damask Rose',1,0),
(4,4,'/src/assets/images/AllSeason&Unisex.jpeg','All Season Signature',1,0)
ON CONFLICT (id) DO UPDATE SET image=EXCLUDED.image;

INSERT INTO product_collections (product_id, collection_key) VALUES
(1,'men_summer'),(2,'men_winter'),(3,'women'),(4,'unisex')
ON CONFLICT (product_id, collection_key) DO UPDATE SET collection_key=EXCLUDED.collection_key;
