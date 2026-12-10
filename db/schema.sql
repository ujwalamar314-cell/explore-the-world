CREATE DATABASE IF NOT EXISTS explore_the_world
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE explore_the_world;

CREATE TABLE IF NOT EXISTS listings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL,
  category ENUM('homestay', 'guide', 'cultural_business', 'tourism_spot') NOT NULL,
  description TEXT NOT NULL,
  country VARCHAR(100) NOT NULL,
  city VARCHAR(120) NOT NULL,
  address VARCHAR(255) DEFAULT NULL,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  price_per_unit DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  price_unit ENUM('night', 'hour', 'day', 'experience') NOT NULL DEFAULT 'experience',
  host_name VARCHAR(120) NOT NULL,
  host_contact VARCHAR(160) DEFAULT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  rating DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_listings_slug (slug),
  KEY idx_listings_category (category),
  KEY idx_listings_coords (latitude, longitude),
  KEY idx_listings_location (country, city)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  listing_id BIGINT UNSIGNED NOT NULL,
  guest_name VARCHAR(120) NOT NULL,
  guest_email VARCHAR(180) NOT NULL,
  guest_phone VARCHAR(40) DEFAULT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  guests_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  total_price DECIMAL(10, 2) NOT NULL,
  status ENUM('pending', 'confirmed', 'cancelled') NOT NULL DEFAULT 'pending',
  notes TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bookings_listing (listing_id),
  KEY idx_bookings_dates (start_date, end_date),
  CONSTRAINT fk_bookings_listing
    FOREIGN KEY (listing_id) REFERENCES listings(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS business_products (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id VARCHAR(80) NOT NULL,
  name VARCHAR(180) NOT NULL,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  description TEXT DEFAULT NULL,
  image_url VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_business_products_biz (business_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  buyer_email VARCHAR(180) NOT NULL,
  buyer_name VARCHAR(120) NOT NULL,
  business_id VARCHAR(80) NOT NULL,
  business_name VARCHAR(180) NOT NULL,
  product_id VARCHAR(80) NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  status ENUM('confirmed', 'cancelled') NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_orders_buyer (buyer_email),
  KEY idx_orders_business (business_id)
) ENGINE=InnoDB;
