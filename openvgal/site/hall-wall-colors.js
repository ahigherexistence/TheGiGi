/**
 * Per-hall wall tint via mesh renderOverlay + overlayColor (low alpha).
 * HighlightLayer was effectively invisible with frozen NodeMaterials in Babylon 8.x in practice here.
 * Tint strength (0.25–1) scales overlay alpha. Colors: openvgal_hall_wall_colors_v1
 */
(function () {
	var STORAGE_KEY = 'openvgal_hall_wall_colors_v1';
	var STRENGTH_KEY = 'openvgal_hall_wall_tint_strength_v1';
	var memMap = null;
	var deferredTintTimer = null;

	function loadTintStrength() {
		try {
			var v = parseFloat(localStorage.getItem(STRENGTH_KEY));
			if (isFinite(v) && v >= 0.25 && v <= 1) return v;
		} catch (e1) {}
		return 1;
	}

	function saveTintStrength(s) {
		try {
			localStorage.setItem(STRENGTH_KEY, String(s));
		} catch (e2) {}
	}

	function loadMap() {
		try {
			var raw = localStorage.getItem(STORAGE_KEY);
			if (!raw && typeof sessionStorage !== "undefined") raw = sessionStorage.getItem(STORAGE_KEY);
			if (raw) {
				var o = JSON.parse(raw);
				memMap = o && typeof o === 'object' && !Array.isArray(o) ? o : {};
				return memMap;
			}
		} catch (e) {
			/* fall through */
		}
		return memMap || {};
	}

	function saveMap(m) {
		memMap = m;
		var json = JSON.stringify(m);
		try {
			localStorage.setItem(STORAGE_KEY, json);
		} catch (e) {
			/* session-only: memMap */
		}
		try {
			if (typeof sessionStorage !== "undefined") sessionStorage.setItem(STORAGE_KEY, json);
		} catch (eS) {}
	}

	function normalizeHex(hex) {
		if (!hex || typeof hex !== 'string') return '';
		hex = hex.trim();
		if (!hex) return '';
		if (hex[0] === '#') hex = hex.slice(1);
		if (hex.length === 3) {
			hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
		}
		if (hex.length === 8 && /^[0-9a-fA-F]{8}$/.test(hex)) {
			hex = hex.slice(0, 6);
		}
		if (!/^[0-9a-fA-F]{6}$/.test(hex)) return '';
		return '#' + hex.toLowerCase();
	}

	function hexToColor3(hex) {
		var h = normalizeHex(hex);
		if (!h) return null;
		h = h.slice(1);
		var r = parseInt(h.slice(0, 2), 16) / 255;
		var g = parseInt(h.slice(2, 4), 16) / 255;
		var b = parseInt(h.slice(4, 6), 16) / 255;
		return new BABYLON.Color3(r, g, b);
	}

	function currentGalleryId() {
		if (typeof window !== 'undefined' && window.current_gallery != null && window.current_gallery !== '') {
			return window.current_gallery;
		}
		if (typeof current_gallery !== 'undefined' && current_gallery != null && current_gallery !== '') {
			return current_gallery;
		}
		return '';
	}

	function disposeLegacyHighlightLayer(scene) {
		if (!scene || !scene.metadata || !scene.metadata._openvgalWallHL) return;
		try {
			scene.metadata._openvgalWallHL.dispose();
		} catch (e0) {}
		try {
			delete scene.metadata._openvgalWallHL;
		} catch (e1) {}
	}

	function isWallTintMesh(mesh) {
		if (!mesh || !mesh.material) return false;
		if (!mesh.isEnabled || !mesh.isEnabled()) return false;
		if (mesh.isVisible === false) return false;
		var mn = mesh.material.name;
		if (!mn || typeof mn !== 'string') return false;

		var meshn = (mesh.name || '').toLowerCase();
		if (meshn.indexOf('door') >= 0) return false;
		if (meshn.indexOf('frame_') >= 0) return false;
		if (meshn.indexOf('artshadow_') >= 0) return false;
		if (meshn.indexOf('lbl_plaque') >= 0) return false;
		if (meshn.indexOf('occupancy_') >= 0) return false;
		if (meshn === 'door_title') return false;
		if (meshn.indexOf('artgrp_') >= 0) return false;
		if (meshn === 'plaques') return false;
		if (meshn.startsWith('f_')) return false;
		if (/floor|ceiling|soffit|ground|sky|exterior/i.test(meshn)) return false;

		if (/^MAT_Gallery_Wall_Room_/i.test(mn)) return true;
		if (mn === 'MAT_Gallery_Walls_Base') return true;
		if (mn === 'MAT_Hall_Walls_Ceiling') return true;

		if (mn.indexOf('MAT_') === 0) {
			if (/Frame|Embossed|Floor|Lights|Overlay|Shadow|Trim|glow|chrome|metal|Counter|Vignette/i.test(mn)) return false;
			if (/Gallery_Floor|Hall_Floor|Ceiling_Lights/i.test(mn)) return false;
			return false;
		}

		if (!/^r?BJS_/i.test(mn)) return false;
		var ml = mn.toLowerCase();
		if (ml.indexOf('glow') >= 0) return false;
		if (ml.indexOf('chrome') >= 0) return false;
		if (ml.indexOf('black_metal') >= 0) return false;
		if (ml.indexOf('floor') >= 0 || ml.indexOf('ceiling') >= 0) return false;
		if (ml.indexOf('wood') >= 0 && ml.indexOf('wall') < 0) return false;

		if (ml.indexOf('wall') >= 0) return true;
		if (/wall|partition|shell|panorama/i.test(meshn)) return true;
		if (/pbrcream|rough_cream|pbrwhite|rough_white|pbrmidgrey|midgrey|default_wall|procedural_wall|pbrwall|pbrmetallicbrown|metallicbrown/i.test(ml)) {
			return true;
		}
		if (/^r?BJS_white$/i.test(mn) && /wall|partition|shell/i.test(meshn)) return true;
		return false;
	}

	function clearMeshOverlay(mesh) {
		if (!mesh) return;
		mesh.renderOverlay = false;
		mesh.overlayColor = new BABYLON.Color4(0, 0, 0, 0);
		if (mesh.metadata) mesh.metadata._openvgalWallTint = false;
	}

	/** Alpha scales with strength slider; keep moderate so emissive walls do not blow out to white screen */
	function overlayAlpha() {
		var s = loadTintStrength();
		return Math.min(0.42, 0.07 + s * 0.38);
	}

	function syncWallTintOverlays(scene, hex) {
        if (!scene || !scene.meshes) return;
        disposeLegacyHighlightLayer(scene);

        var c3 = hex ? hexToColor3(hex) : null;
        var matched = 0;

        for (var j = 0; j < scene.meshes.length; j++) {
            var mesh = scene.meshes[j];
            
            // 1. Check if this mesh is actually a wall
            if (!isWallTintMesh(mesh)) {
                if (mesh.metadata && mesh.metadata._openvgalWallTint) clearMeshOverlay(mesh);
                continue;
            }

            // 2. Apply the color to the Node Material Block
            if (c3 && mesh.material) {
                var colorBlock = mesh.material.getInputBlockByPredicate ? 
                    mesh.material.getInputBlockByPredicate(function(b) { 
                        return b.name === "Color3" || b.declarationName === "Color3"; 
                    }) : null;

                if (colorBlock) {
                    colorBlock.value = c3;
                    mesh.renderOverlay = false; // Disable the old dark overlay
                    mesh.receiveShadows = false; // Keep the wall bright
                    
                    // Mark metadata so we know this wall is 'tinted'
                    mesh.metadata = mesh.metadata || {};
                    mesh.metadata._openvgalWallTint = true;
                    matched++;
                }
            } else {
                // If no color (hex is null), clear it
                clearMeshOverlay(mesh);
            }
        }

        // 3. Debugging
        if (hex && matched === 0 && typeof console !== 'undefined' && console.warn) {
            console.warn('openvgal wall tint: no wall meshes matched. Check if Node Material has a block named "Color3".');
        }
    }

	function forEachMeshInAssetContainer(container, fn) {
		if (!container || !container.meshes) return;
		for (var i = 0; i < container.meshes.length; i++) {
			fn(container.meshes[i]);
		}
	}

	function scheduleDeferredTint(scene, hallId, hex) {
		if (deferredTintTimer) {
			clearTimeout(deferredTintTimer);
			deferredTintTimer = null;
		}
		deferredTintTimer = setTimeout(function () {
			deferredTintTimer = null;
			if (!scene) return;
			var cg = currentGalleryId();
			if (cg !== hallId) return;
			var hx = hex !== undefined && hex !== null ? hex : normalizeHex(loadMap()[hallId] || '');
			syncWallTintOverlays(scene, hx);
		}, 120);
	}

	window.applyOpenVgalHallWallTint = function (scene, hallId, optHex) {
		if (!scene || !hallId) return;
		var hex = optHex !== undefined ? normalizeHex(optHex) : normalizeHex(loadMap()[hallId] || '');
		syncWallTintOverlays(scene, hex);
		scheduleDeferredTint(scene, hallId, hex);
	};

	window.openVgalSetHallWallColor = function (hallId, hexRaw) {
		var hex = normalizeHex(hexRaw);
		var map = loadMap();
		if (!hex) {
			delete map[hallId];
		} else {
			map[hallId] = hex;
		}
		saveMap(map);

		var cg = currentGalleryId();
		if (typeof scene !== 'undefined' && scene && cg === hallId) {
			syncWallTintOverlays(scene, hex);
			scheduleDeferredTint(scene, hallId, hex);
		}

		if (typeof galleries !== 'undefined' && galleries[hallId]) {
			forEachMeshInAssetContainer(galleries[hallId], function (mesh) {
				if (!isWallTintMesh(mesh)) return;
				clearMeshOverlay(mesh);
			});
		}
	};

	window.openVgalGetStoredHallWallColor = function (hallId) {
		return loadMap()[hallId] || '';
	};

	window.openVgalWallColorStorageKey = STORAGE_KEY;

	window.openVgalGetHallWallTintStrength = function () {
		return loadTintStrength();
	};

	window.openVgalSetHallWallTintStrength = function (value) {
		var s = parseFloat(value);
		if (!isFinite(s)) return;
		s = Math.max(0.25, Math.min(1, s));
		saveTintStrength(s);
		var cg = currentGalleryId();
		if (typeof scene !== 'undefined' && scene && cg) {
			window.applyOpenVgalHallWallTint(scene, cg);
		}
	};

	window.openVgalRefreshWallHighlightCamera = function (scene) {
		if (!scene) return;
		var id = currentGalleryId();
		if (id && typeof window.applyOpenVgalHallWallTint === 'function') {
			window.applyOpenVgalHallWallTint(scene, id);
		}
	};
})();
