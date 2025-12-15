import tensorflow as tf
from tensorflow.keras.preprocessing.image import ImageDataGenerator
from tensorflow.keras.applications.mobilenet_v2 import MobileNetV2, preprocess_input
from tensorflow.keras.layers import Dense, GlobalAveragePooling2D, Dropout
from tensorflow.keras.models import Model
from tensorflow.keras.optimizers import Adam
from sklearn.utils import class_weight
import numpy as np
import json
import os
from collections import Counter

# --- CONFIGURATION ---
DATASET_DIR = r'E:\US INFOTECH PYTHON PROJECTS\farmeasy\Soil_Train'
IMG_SIZE = (224, 224)
BATCH_SIZE = 32
EPOCHS = 20  # More epochs to ensure it learns the harder classes
LEARNING_RATE = 0.0001

# 1. Check Data Distribution First
# This debugging step tells us WHY the model is biased
print("--- CHECKING DATASET ---")
counts = {}
for class_name in os.listdir(DATASET_DIR):
    class_path = os.path.join(DATASET_DIR, class_name)
    if os.path.isdir(class_path):
        num_images = len(os.listdir(class_path))
        counts[class_name] = num_images
        print(f"Found {num_images} images for {class_name}")

if not counts:
    raise ValueError("No folders found! Check your path.")

most_common = max(counts.values())
least_common = min(counts.values())
print(f"Imbalance Factor: {most_common / least_common:.2f}x")
print("------------------------")

# 2. Data Augmentation (Heavy augmentation for robust learning)
train_datagen = ImageDataGenerator(
    preprocessing_function=preprocess_input,
    rotation_range=40,      # High rotation
    width_shift_range=0.3,
    height_shift_range=0.3,
    shear_range=0.3,
    zoom_range=0.3,
    horizontal_flip=True,
    fill_mode='nearest',
    validation_split=0.2
)

# 3. Load Generators
train_generator = train_datagen.flow_from_directory(
    DATASET_DIR,
    target_size=IMG_SIZE,
    batch_size=BATCH_SIZE,
    class_mode='categorical',
    subset='training',
    shuffle=True
)

validation_generator = train_datagen.flow_from_directory(
    DATASET_DIR,
    target_size=IMG_SIZE,
    batch_size=BATCH_SIZE,
    class_mode='categorical',
    subset='validation'
)

# 4. Compute Heavy Class Weights
# We punish the model HEAVILY if it gets a small class wrong
class_weights = class_weight.compute_class_weight(
    class_weight='balanced',
    classes=np.unique(train_generator.classes),
    y=train_generator.classes
)
weights_dict = dict(enumerate(class_weights))
print(f"Forcing Balance with Weights: {weights_dict}")

# 5. Build Model (Fine Tuning)
base_model = MobileNetV2(weights='imagenet', include_top=False, input_shape=(224, 224, 3))

# Unfreeze more layers to learn specific soil textures
base_model.trainable = True
# Only freeze the very first layers (basic shapes)
for layer in base_model.layers[:50]:
    layer.trainable = False

x = base_model.output
x = GlobalAveragePooling2D()(x)
x = Dropout(0.4)(x)  # High dropout to force generalization
predictions = Dense(len(train_generator.class_indices), activation='softmax')(x)

model = Model(inputs=base_model.input, outputs=predictions)

# 6. Compile
model.compile(optimizer=Adam(learning_rate=LEARNING_RATE),
              loss='categorical_crossentropy',
              metrics=['accuracy'])

# 7. Train
# We use the weights_dict here to simulate "training one by one"
# by giving equal importance to every class mathematically.
print("Starting Balanced Training...")
history = model.fit(
    train_generator,
    steps_per_epoch=train_generator.samples // BATCH_SIZE,
    validation_data=validation_generator,
    validation_steps=validation_generator.samples // BATCH_SIZE,
    epochs=EPOCHS,
    class_weight=weights_dict  # <--- This is the key fix
)

# 8. Save
model.save('soil_analysis_model.h5')
with open('class_indices.json', 'w') as f:
    json.dump(train_generator.class_indices, f)

print("✅ Model trained with Balance Enforcement!")