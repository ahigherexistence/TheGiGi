	//user custom variables that are not modified in general
	const debug_scene=false;
	const margin=0.2; 			//frame margin
	const item_separation=0.05; 	//separation from the wall
	const max_lights=14;



//declarations
	var canvas = document.getElementById("renderCanvas");
	var sceneToRender = null;
	var percentage_template=0;
	var percentage_materials=0;
	var percentage_artwork=0;
	let config_file_content;
	let style_file_content;
	let fontContent;
	var galleries=new Object();
	var scene=null;
	var current_gallery;
	var door_material, wall_material, floor_material, header_material;
	var BJS_materials={};
	var manual_navigation_idx = null;
	var gallery_doors = [];
	var gallery_artworks = [];

	/** Per-room artwork edits: by mesh name, image ID (# from metadata), and resource path; also persisted to localStorage. */
	window.openvgalSessionArtworkByGallery = window.openvgalSessionArtworkByGallery || {};

	function openvgalGetLayoutStorageKey() {
		var base = typeof config_file_name !== "undefined" ? String(config_file_name) : "openvgal_default";
		return "openvgal_art_layout_v2_" + base.replace(/[^a-zA-Z0-9._-]/g, "_");
	}

	function openvgalEnsureGalleryStoreShape(store) {
		if (!store || typeof store !== "object") return { byMesh: {}, byImageId: {}, byResource: {} };
		if (store.byMesh && store.byImageId && store.byResource) return store;
		var byMesh = {};
		for (var k in store) {
			if (!Object.prototype.hasOwnProperty.call(store, k)) continue;
			if (k === "byMesh" || k === "byImageId" || k === "byResource") continue;
			byMesh[k] = store[k];
		}
		return { byMesh: byMesh, byImageId: {}, byResource: {} };
	}

	function openvgalMigrateSessionStoresFromFlat() {
		var all = window.openvgalSessionArtworkByGallery;
		for (var gk in all) {
			if (!Object.prototype.hasOwnProperty.call(all, gk)) continue;
			all[gk] = openvgalEnsureGalleryStoreShape(all[gk]);
		}
	}

	function openvgalLoadSessionFromStorage() {
		try {
			var raw = localStorage.getItem(openvgalGetLayoutStorageKey());
			if (!raw) return;
			var parsed = JSON.parse(raw);
			if (parsed && typeof parsed === "object") {
				window.openvgalSessionArtworkByGallery = parsed;
				openvgalMigrateSessionStoresFromFlat();
			}
		} catch (e) {}
	}

	function openvgalSerializeSessionToStorage() {
		try {
			localStorage.setItem(openvgalGetLayoutStorageKey(), JSON.stringify(window.openvgalSessionArtworkByGallery));
		} catch (e) {}
	}

	function openvgalParseImageIdFromMetadata(metaStr) {
		if (!metaStr || typeof metaStr !== "string") return null;
		var m = metaStr.match(/^ID\s*#(\d+)/i);
		return m ? m[1] : null;
	}

	function openvgalDictKeyForMeshName(galleryKey, meshName) {
		if (!config_file_content || !config_file_content[galleryKey]) return null;
		var gallery = config_file_content[galleryKey];
		var dict_items = Object.keys(gallery).filter(function (key) {
			return gallery[key]["resource_type"] === "image";
		});
		for (var ji = 0; ji < dict_items.length; ji++) {
			if (dict_items[ji] + "_" + (ji + 3) === meshName) return dict_items[ji];
		}
		return null;
	}

	function openvgalBuildSessionEntryFromRoot(sroot) {
		if (!sroot || !sroot.metadata) return null;
		var smd = sroot.metadata;
		var sip = smd.openvgalInitialPosition;
		var entry = {
			nudgeAlong: smd.openvgalNudgeAlong != null ? smd.openvgalNudgeAlong : 0,
			nudgeUp: smd.openvgalNudgeUp != null ? smd.openvgalNudgeUp : 0,
			resizeFactor: smd.openvgalResizeFactor != null && smd.openvgalResizeFactor > 0 ? smd.openvgalResizeFactor : 1,
			initialPosition: sip ? { x: sip.x, y: sip.y, z: sip.z } : null
		};
		if (smd.openvgalArtworkHidden) entry.hidden = true;
		return entry;
	}

	function openvgalUpsertSessionEntryForMesh(galleryKey, meshName, entry) {
		if (!galleryKey || !meshName || !entry) return;
		window.openvgalSessionArtworkByGallery[galleryKey] = openvgalEnsureGalleryStoreShape(window.openvgalSessionArtworkByGallery[galleryKey]);
		var store = window.openvgalSessionArtworkByGallery[galleryKey];
		store.byMesh[meshName] = entry;
		if (!config_file_content || !config_file_content[galleryKey]) {
			openvgalSerializeSessionToStorage();
			return;
		}
		var dk = openvgalDictKeyForMeshName(galleryKey, meshName);
		if (!dk) {
			openvgalSerializeSessionToStorage();
			return;
		}
		var ge = config_file_content[galleryKey][dk];
		if (!ge) {
			openvgalSerializeSessionToStorage();
			return;
		}
		if (ge.resource) store.byResource[ge.resource] = entry;
		var pid = openvgalParseImageIdFromMetadata(ge.metadata);
		if (pid != null) store.byImageId[String(pid)] = entry;
		openvgalSerializeSessionToStorage();
	}

	function openvgalReindexGallerySessionKeys(galleryKey) {
		if (!galleryKey || !config_file_content || !config_file_content[galleryKey]) return;
		window.openvgalSessionArtworkByGallery[galleryKey] = openvgalEnsureGalleryStoreShape(window.openvgalSessionArtworkByGallery[galleryKey]);
		var store = window.openvgalSessionArtworkByGallery[galleryKey];
		store.byImageId = {};
		store.byResource = {};
		for (var meshName in store.byMesh) {
			if (!Object.prototype.hasOwnProperty.call(store.byMesh, meshName)) continue;
			var entry = store.byMesh[meshName];
			if (!entry) continue;
			var dk = openvgalDictKeyForMeshName(galleryKey, meshName);
			if (!dk || !config_file_content[galleryKey][dk]) continue;
			var ge = config_file_content[galleryKey][dk];
			if (ge.resource) store.byResource[ge.resource] = entry;
			var pid = openvgalParseImageIdFromMetadata(ge.metadata);
			if (pid != null) store.byImageId[String(pid)] = entry;
		}
	}

	function openvgalGetSessionArtworkEntryMerged(galleryKey, meshName) {
		if (!galleryKey || !meshName) return null;
		var store = window.openvgalSessionArtworkByGallery[galleryKey];
		if (!store) return null;
		store = openvgalEnsureGalleryStoreShape(store);
		window.openvgalSessionArtworkByGallery[galleryKey] = store;
		if (store.byMesh[meshName]) return store.byMesh[meshName];
		if (!config_file_content || !config_file_content[galleryKey]) return null;
		var dk = openvgalDictKeyForMeshName(galleryKey, meshName);
		if (!dk) return null;
		var ge = config_file_content[galleryKey][dk];
		if (!ge) return null;
		if (ge.resource && store.byResource[ge.resource]) return store.byResource[ge.resource];
		var pid = openvgalParseImageIdFromMetadata(ge.metadata);
		if (pid != null && store.byImageId[String(pid)]) return store.byImageId[String(pid)];
		return null;
	}

	var openvgalOmegaCheckpointPos = null;
	var openvgalOmegaCheckpointTarget = null;
	var openvgalOmegaExpectPullback = false;

	function openvgalResetOmegaFramingState() {
		openvgalOmegaCheckpointPos = null;
		openvgalOmegaCheckpointTarget = null;
		openvgalOmegaExpectPullback = false;
	}

	function openvgalSaveOmegaCheckpointFromCamera(cam) {
		if (!cam) return;
		openvgalOmegaCheckpointPos = cam.position.clone();
		openvgalOmegaCheckpointTarget = cam.getTarget().clone();
	}

	function openvgalCameraDiffersFromOmegaCheckpoint(cam) {
		if (!openvgalOmegaCheckpointPos || !openvgalOmegaCheckpointTarget || !cam) return true;
		if (BABYLON.Vector3.Distance(cam.position, openvgalOmegaCheckpointPos) > 0.12) return true;
		if (BABYLON.Vector3.Distance(cam.getTarget(), openvgalOmegaCheckpointTarget) > 0.12) return true;
		return false;
	}

	function openvgalSnapshotGalleryArtworkSession(galleryKey) {
		if (!galleryKey || !scene) return;
		if (!gallery_artworks || !gallery_artworks.length) return;
		window.openvgalSessionArtworkByGallery[galleryKey] = openvgalEnsureGalleryStoreShape(window.openvgalSessionArtworkByGallery[galleryKey]);
		var store = window.openvgalSessionArtworkByGallery[galleryKey];
		for (var si = 0; si < gallery_artworks.length; si++) {
			var sname = gallery_artworks[si];
			var sroot = scene.getNodeByName("artgrp_" + sname);
			if (!sroot || !sroot.metadata) continue;
			var entry = openvgalBuildSessionEntryFromRoot(sroot);
			if (!entry) continue;
			store.byMesh[sname] = entry;
			if (config_file_content && config_file_content[galleryKey]) {
				var dk = openvgalDictKeyForMeshName(galleryKey, sname);
				if (dk && config_file_content[galleryKey][dk]) {
					var ge = config_file_content[galleryKey][dk];
					if (ge.resource) store.byResource[ge.resource] = entry;
					var pid = openvgalParseImageIdFromMetadata(ge.metadata);
					if (pid != null) store.byImageId[String(pid)] = entry;
				}
			}
		}
		openvgalSerializeSessionToStorage();
	}

	function openvgalPersistSelectedArtworkSessionEdits() {
		var gk = typeof window.current_gallery !== "undefined" ? window.current_gallery : current_gallery;
		if (!gk || !scene) return;
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (!gallery_artworks || !gallery_artworks.length) return;
		var nm = gallery_artworks[manual_navigation_idx];
		if (!nm) return;
		var root = scene.getNodeByName("artgrp_" + nm);
		if (!root || !root.metadata) return;
		var entry = openvgalBuildSessionEntryFromRoot(root);
		if (entry) openvgalUpsertSessionEntryForMesh(gk, nm, entry);
	}

	//new materials
	var floor_mat, walls_mat, ceiling_mat, board_mat;

	//device detections
	var isTouchDevice = false;


	var deviceAgent = navigator.userAgent.toLowerCase();
	isTouchDevice = (deviceAgent.match(/(iphone|ipod|ipad)/) || deviceAgent.match(/(android)/) || deviceAgent.match(/(iemobile)/) || deviceAgent.match(/iphone/i) || deviceAgent.match(/ipad/i) || deviceAgent.match(/ipod/i) || deviceAgent.match(/blackberry/i) || deviceAgent.match(/bada/i));

	//loads the gallery file and updates the loading bar
	var loadAsset = async(file, scene)=>{
		return new Promise((res,rej)=>{



			if (document.getElementById("loaded")!=undefined) {
				document.getElementById("loaded").id= "loader";
				document.getElementById("loader").style.display = "flex";
				document.getElementById("loadingBar_template").style.width="0%";
			};
			BABYLON.SceneLoader.LoadAssetContainer(glb_location, file, scene, function (container) {
				if (container.cameras){
					container.cameras.pop();
				}
				res(container)
			},
			function (evt) {
			// onProgress

				if (evt.lengthComputable) {
					let total=evt.total;
					//if (evt.srcElement.getResponseHeader('content-encoding')){
					//compressed content assume 25% compression
					//	total=total*0.75;
					//}
					percentage_template = (evt.loaded * 100 / total).toFixed();
				} else {
					//assume a 20MB file
					percentage_template = (evt.loaded * 100 / 20000000).toFixed();
					};


				document.getElementById("percentLoaded_template").textContent = `${percentage_template}%`;
				document.getElementById("loadingBar_template").style.width =`${percentage_template}%`;

		});
	})


	}

	// Logo material BJS_glow_masked originally used a flat gray RGB + texture red as alpha.
	// Rewire to sample full texture RGBA and derive alpha from luminance so color logos read true
	// on black (or dark) backgrounds while staying compatible with the classic white-on-black asset.
	function patchGlowMaskedMaterialJson(materialJson) {
		if (!materialJson || !materialJson.blocks) return;
		var textureBlock = null;
		for (var i = 0; i < materialJson.blocks.length; i++) {
			if (materialJson.blocks[i].customType === 'BABYLON.TextureBlock') {
				textureBlock = materialJson.blocks[i];
				break;
			}
		}
		if (!textureBlock) return;
		var frag = null;
		for (var j = 0; j < materialJson.blocks.length; j++) {
			if (materialJson.blocks[j].customType === 'BABYLON.FragmentOutputBlock') {
				frag = materialJson.blocks[j];
				break;
			}
		}
		if (!frag || !frag.inputs) return;
		var rgbaIn = null;
		var aIn = null;
		for (var k = 0; k < frag.inputs.length; k++) {
			if (frag.inputs[k].name === 'rgba') rgbaIn = frag.inputs[k];
			if (frag.inputs[k].name === 'a') aIn = frag.inputs[k];
		}
		if (rgbaIn) {
			rgbaIn.targetBlockId = textureBlock.id;
			rgbaIn.targetConnectionName = 'rgba';
		}
		if (aIn) {
			delete aIn.targetBlockId;
			delete aIn.targetConnectionName;
			delete aIn.inputName;
		}
		for (var m = 0; m < materialJson.blocks.length; m++) {
			if (materialJson.blocks[m].customType === 'BABYLON.ImageSourceBlock' && materialJson.blocks[m].texture) {
				materialJson.blocks[m].texture.getAlphaFromRGB = true;
				materialJson.blocks[m].texture.hasAlpha = true;
				break;
			}
		}
	}

	// Load a NodeMaterial JSON, rewriting hardcoded texture URLs to use materials_folder
	async function loadNodeMaterial(name, jsonUrl, scene) {
		const response = await fetch(jsonUrl);
		let text = await response.text();
		text = text.replaceAll('http://localhost/materials/', '');

		// Try local logo first, fall back to CDN (same pattern as overlay.html)
		if (text.includes('"logo.png"')) {
			const localLogoPath = openvgal_location + '/materials/logo.png';
			if (doesFileExist(localLogoPath)) {
				const logoAbsUrl = new URL(localLogoPath, window.location.href).href;
				text = text.replaceAll('"logo.png"', '"' + logoAbsUrl + '"');
			}
		}

		const materialJson = JSON.parse(text);
		if (jsonUrl.indexOf('BJS_glow_masked') !== -1 || jsonUrl.indexOf('MAT_Hall_Counter_Overlay') !== -1) {
			patchGlowMaskedMaterialJson(materialJson);
		}
		const mat = BABYLON.NodeMaterial.Parse(materialJson, scene, materials_folder + '/');
		mat.name = name;
		return mat;
	}

	function doesFileExist(urlToFile) {
		var xhr = new XMLHttpRequest();
		xhr.open('HEAD', urlToFile, false);
		xhr.send();
		return xhr.status >= 200 && xhr.status < 300;
	}

	/** Load MAT_*.json when present, else legacy BJS_*.json; store under canonical key. */
    async function ensureNodeMaterialForMesh(scene, rawNameFromGlb) {
        // Resolve the canonical material key (may be overridden by a custom resolver)
        var key = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(rawNameFromGlb) : rawNameFromGlb;
        if (BJS_materials[key]) return BJS_materials[key];

        // Original expected filenames (e.g., MAT_Hall_Trim_DoorFrames.json)
        var primary = materials_folder + "/" + key + ".json";
        // Legacy fallback derived from the raw GLB name (historical behaviour)
        var legacy = String(rawNameFromGlb).replace(/^r/, "");
        var fallback = materials_folder + "/" + legacy + ".json";

        // New renamed assets (BJS_*) that the user introduced. Map old keys to new filenames.
        const renamedMap = {
            "MAT_Hall_Trim_DoorFrames": "BJS_black_metal",
            "MAT_Hall_Walls_Ceiling": "BJS_PBRcream",
            "MAT_Hall_Floor": "BJS_rough_cream",
            "MAT_Hall_Counter_Overlay": "BJS_glow_masked",
            "MAT_Universal_Door_Text_Embossed": "BJS_PBRmetallicBrown",
            "MAT_Gallery_Frames_Base": "BJS_PBRcream" // fallback for frames if needed
        };

        // Determine if a renamed version exists locally; if so, prefer it.
        var renamedKey = renamedMap[key];
        var renamedPath = renamedKey ? materials_folder + "/" + renamedKey + ".json" : null;

        // Choose the first URL that actually exists (HEAD 200). Order of preference:
        // 1. Renamed local file
        // 2. Primary original file
        // 3. Legacy fallback
        var url = null;
        if (renamedPath && doesFileExist(renamedPath)) {
            url = renamedPath;
        } else if (doesFileExist(primary)) {
            url = primary;
        } else if (doesFileExist(fallback)) {
            url = fallback;
        } else {
            // If none exist, log a warning and skip loading to avoid a crash.
            console.warn(`openvgal: material file not found for key '${key}'. Skipping material load.`);
            return null;
        }

        BJS_materials[key] = await loadNodeMaterial(key, url, scene);
        return BJS_materials[key];
    }

	/** One NodeMaterial clone per gallery so wall tint / edits do not leak across rooms. */
	function openvgalDecoupleGalleryWallMaterials(scene, galleryKey) {
		if (!scene || !galleryKey || typeof BABYLON === "undefined") return;
		var baseKey = "MAT_Gallery_Walls_Base";
		if (!BJS_materials[baseKey]) return;
		var roomKey = "MAT_Gallery_Wall_Room_" + String(galleryKey).replace(/[^a-zA-Z0-9._-]/g, "_");
		if (!BJS_materials[roomKey]) {
			try {
				BJS_materials[roomKey] = BJS_materials[baseKey].clone(roomKey);
			} catch (e1) {
				console.warn("openvgal: gallery wall clone failed", e1);
				return;
			}
		}
		for (var i = 0; i < scene.meshes.length; i++) {
			var m = scene.meshes[i];
			if (!m.material) continue;
			var rawName = m.material.name;
			var resolved = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(rawName) : rawName;
			if (resolved !== baseKey) continue;
			var n = (m.name || "").toLowerCase();
			if (n.indexOf("frame_") >= 0 || n.indexOf("door") >= 0) continue;
			m.material = BJS_materials[roomKey];
		}
	}

	/** One NodeMaterial clone per picture frame mesh so frame tint does not leak across works or doors. */
	function openvgalDecoupleArtFrameMaterials(scene) {
		if (!scene || typeof BABYLON === "undefined") return;
		var baseKey = "MAT_Gallery_Frames_Base";
		if (!BJS_materials[baseKey] || typeof BJS_materials[baseKey].clone !== "function") return;
		var base = BJS_materials[baseKey];
		function assignClone(mesh, idSuffix) {
			if (!mesh || !mesh.material) return;
			if ((mesh.material.name || "").indexOf("MAT_Art_Frame_") === 0) return;
			var res = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(mesh.material.name) : mesh.material.name;
			if (res !== baseKey && mesh.material.name !== baseKey) return;
			var fid = "MAT_Art_Frame_" + idSuffix.replace(/[^a-zA-Z0-9._-]/g, "_");
			if (!BJS_materials[fid]) {
				try {
					BJS_materials[fid] = base.clone(fid);
				} catch (eF) {
					return;
				}
			}
			mesh.material = BJS_materials[fid];
		}
		for (var i = 0; i < scene.meshes.length; i++) {
			var m = scene.meshes[i];
			if (m.name.indexOf("frame_") === 0) {
				m.createNormals(true);
				assignClone(m, m.name);
				m.alwaysSelectAsActiveMesh = true;
			}
		}
		var arch = scene.getMeshByName("frames");
		if (arch) {
			arch.createNormals(true);
			assignClone(arch, "glb_frames");
			arch.alwaysSelectAsActiveMesh = true;
		}
	}

	// Toggle plaque visibility at runtime (called from overlay.html switch)
	window.togglePlaques = function(checkbox) {
		if (!scene) return;
		var on = checkbox.checked;
		var plaqueMesh = scene.getMeshByName("plaques");
		if (plaqueMesh) plaqueMesh.isVisible = on;
		for (var pi = 0; pi < scene.meshes.length; pi++) {
			var m = scene.meshes[pi];
			if (m.name.indexOf("lbl_plaque_") === 0) m.isVisible = on;
		}
	};

	function openvgalGetWallTangentAxes(artRoot) {
		artRoot.computeWorldMatrix(true);
		var wm = artRoot.getWorldMatrix();
		var along = BABYLON.Vector3.TransformNormal(new BABYLON.Vector3(1, 0, 0), wm);
		var up = BABYLON.Vector3.TransformNormal(new BABYLON.Vector3(0, 1, 0), wm);
		along.normalize();
		up.normalize();
		return { along: along, up: up };
	}

	function openvgalSyncArtworkPositionFromNudge(artRoot) {
		if (!artRoot || !artRoot.metadata || !artRoot.metadata.openvgalInitialPosition) return;
		var du = artRoot.metadata.openvgalNudgeAlong || 0;
		var dv = artRoot.metadata.openvgalNudgeUp || 0;
		var ax = openvgalGetWallTangentAxes(artRoot);
		var p = artRoot.metadata.openvgalInitialPosition
			.add(ax.along.scale(du))
			.add(ax.up.scale(dv));
		artRoot.position.copyFrom(p);
	}

	function openvgalPullbackToRoomCenterViewingArtwork() {
		if (!scene || !scene.activeCamera) return;
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (!gallery_artworks || !gallery_artworks.length) return;
		var meshName = gallery_artworks[manual_navigation_idx];
		if (!meshName) return;
		var pic = scene.getMeshByName(meshName);
		if (!pic) return;
		pic.computeWorldMatrix(true);
		var artCenter = pic.getBoundingInfo().boundingBox.centerWorld.clone();
		var camera = scene.activeCamera;
		camera.position.copyFrom(new BABYLON.Vector3(0, 1.5, 0));
		camera.setTarget(artCenter);
	}

	/** Same framing as legacy manual_move: in front of work, using live mesh center (nudge-aware). */
	window.openvgalZoomToSelectedArtwork = function () {
		if (!scene || !scene.activeCamera) return;
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (!gallery_artworks || !gallery_artworks.length) return;
		if (!config_file_content) return;
		var gk = typeof window.current_gallery !== "undefined" ? window.current_gallery : current_gallery;
		if (!gk || !config_file_content[gk]) return;
		var gallery = config_file_content[gk];
		var dict_items = Object.keys(gallery).filter(function (key) {
			return gallery[key]["resource_type"] === "image";
		});
		if (!dict_items.length || manual_navigation_idx >= dict_items.length) return;
		var meshName = gallery_artworks[manual_navigation_idx];
		if (!meshName) return;
		var dictKey = dict_items[manual_navigation_idx];
		var pic = scene.getMeshByName(meshName);
		if (!pic) return;
		pic.computeWorldMatrix(true);
		var centerWorld = pic.getBoundingInfo().boundingBox.centerWorld.clone();
		var item_vector_array = JSON.parse(gallery[dictKey]["vector"]);
		var target_vector = new BABYLON.Vector3(item_vector_array[0], item_vector_array[2], item_vector_array[1]).normalize();
		var camera = scene.activeCamera;
		var dist = window.innerWidth > 600 ? 4 : 6;
		camera.position = centerWorld.add(target_vector.scale(dist));
		camera.setTarget(centerWorld);
	};

	/**
	 * Ω: first action (or after user moved camera) = zoom to artwork; second consecutive action without camera move =
	 * stand at room center still facing that work; then alternates.
	 */
	window.openvgalApplyOmegaFraming = function () {
		if (!scene || !scene.activeCamera) return;
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		var cam = scene.activeCamera;
		var interrupted = openvgalCameraDiffersFromOmegaCheckpoint(cam);
		if (interrupted || !openvgalOmegaExpectPullback) {
			window.openvgalZoomToSelectedArtwork();
			openvgalOmegaExpectPullback = true;
		} else {
			openvgalPullbackToRoomCenterViewingArtwork();
			openvgalOmegaExpectPullback = false;
		}
		openvgalSaveOmegaCheckpointFromCamera(scene.activeCamera);
	};

	window.initFunction = async function() {
		var createDefaultEngine = function() {
			return new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true,  disableWebGL2Support: false});
		};

		var asyncEngineCreation = async function() {
			try {
				return createDefaultEngine();
			} catch(e) {
				console.log("the available createEngine function failed. Creating the default engine instead");
			return createDefaultEngine();
			}
		}




	    var startRenderLoop = function (engine, canvas) {
            engine.runRenderLoop(function () {
                if (sceneToRender && sceneToRender.activeCamera) {
                    sceneToRender.render();
                }
            });
        }
        var createScene =  function () {
            var scene = new BABYLON.Scene(engine);

			//add default camera
			const camera = new BABYLON.UniversalCamera("camera", new BABYLON.Vector3(0, 1.5, -5), scene);
			camera.attachControl();

			camera.applyGravity = true;
			camera.checkCollisions = true;

			camera.ellipsoid = new BABYLON.Vector3(1, 0.9, 1);

			// Shared by desktop walk (WASD) + arrow-key look: Shift = sprint, Z = 10% speed. Space = jump.
			var openvgalKbdShiftHeld = false;
			var openvgalKbdZHeld = false;
			var openvgalPlanarSprintMult = 2;
			var openvgalFineSpeedMult = 0.1;

			if (isTouchDevice) {
				camera.minZ = 0.045;
				camera.speed = 0.25;
				//camera.angularSensibility = 4000;

				camera.touchAngularSensibility=15000; //higher is slower
				camera.touchMoveSensibility=600;


			} else {
				camera.minZ = 0.45;
				camera.speed = 0.25;
				camera.angularSensibility = 4000;

				// WASD only for walk. Default UniversalCamera also binds arrow keys to move — replace arrays so arrows are look-only.
				camera.keysUp = [87];
				camera.keysDown = [83];
				camera.keysLeft = [65];
				camera.keysRight = [68];

				// Shift: faster walk. Hold Z: 10% walk speed. Space: jump (not slow-mo).
				camera._openvgalBaseMoveSpeed = camera.speed;
				function openvgalRefreshWalkSpeedFromKeys(e) {
					if (e && e.getModifierState) {
						openvgalKbdShiftHeld = e.getModifierState("Shift");
					}
					var sprint = openvgalKbdShiftHeld ? openvgalPlanarSprintMult : 1;
					var fine = openvgalKbdZHeld ? openvgalFineSpeedMult : 1;
					camera.speed = camera._openvgalBaseMoveSpeed * sprint * fine;
				}
				function openvgalTryJump(cam) {
					if (!cam) return;
					try {
						if (typeof cam.moveWithCollisions === "function") {
							cam.moveWithCollisions(new BABYLON.Vector3(0, 0.34, 0));
						} else {
							cam.position.y += 0.2;
						}
					} catch (eJ) {
						try { cam.position.y += 0.18; } catch (e2) {}
					}
				}
				window.addEventListener("keydown", function (ke) {
					if (ke.key === "z" || ke.key === "Z") {
						openvgalKbdZHeld = true;
					}
					if (ke.code === "Space" || ke.key === " ") {
						if (!ke.repeat) {
							ke.preventDefault();
							openvgalTryJump(camera);
						}
					}
					openvgalRefreshWalkSpeedFromKeys(ke);
				});
				window.addEventListener("keyup", function (ke) {
					if (ke.key === "z" || ke.key === "Z") {
						openvgalKbdZHeld = false;
					}
					openvgalRefreshWalkSpeedFromKeys(ke);
				});
				window.addEventListener("blur", function () {
					openvgalKbdZHeld = false;
					openvgalKbdShiftHeld = false;
					camera.speed = camera._openvgalBaseMoveSpeed;
				});
			}


			// Lighting managed by openvgal-lighting.js
			initGalleryLighting(scene, config_file_content);

			scene.clearColor = new BABYLON.Color3(0.2, 0.3, 0.4);
			if (debug_scene) {
				scene.debugLayer.show();
				}

			// Ctrl+Shift+D toggles the Babylon.js Inspector
			window.addEventListener("keydown", function (e) {
				if (e.ctrlKey && e.shiftKey && e.key === "D") {
					e.preventDefault();
					if (scene.debugLayer.isVisible()) {
						scene.debugLayer.hide();
					} else {
						scene.debugLayer.show();
					}
				}
			});

			// Arrow keys: same intent as mouse-look (yaw / pitch). WASD remains movement.
			// Shift / Z multipliers match desktop walk when not on touch.
			var openvgalArrowLook = { ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };
			scene.onKeyboardObservable.add(function (kbInfo) {
				if (kbInfo.type !== BABYLON.KeyboardEventTypes.KEYDOWN && kbInfo.type !== BABYLON.KeyboardEventTypes.KEYUP) return;
				var ev = kbInfo.event;
				var k = ev.key;
				if (k !== "ArrowLeft" && k !== "ArrowRight" && k !== "ArrowUp" && k !== "ArrowDown") return;
				ev.preventDefault();
				openvgalArrowLook[k] = kbInfo.type === BABYLON.KeyboardEventTypes.KEYDOWN;
			});
			scene.registerBeforeRender(function () {
				var cam = scene.activeCamera;
				if (!cam) return;
				var eng = typeof window.engine !== "undefined" ? window.engine : null;
				if (!eng || !eng.getDeltaTime) return;
				if (!openvgalArrowLook.ArrowLeft && !openvgalArrowLook.ArrowRight && !openvgalArrowLook.ArrowUp && !openvgalArrowLook.ArrowDown) return;
				var dt = Math.min(eng.getDeltaTime() / 1000, 0.12);
				var radPerSec = 1.35;
				var sprint = openvgalKbdShiftHeld ? openvgalPlanarSprintMult : 1;
				var fine = openvgalKbdZHeld ? openvgalFineSpeedMult : 1;
				var step = radPerSec * dt * sprint * fine;
				if (openvgalArrowLook.ArrowLeft) cam.rotation.y -= step;
				if (openvgalArrowLook.ArrowRight) cam.rotation.y += step;
				if (openvgalArrowLook.ArrowUp) cam.rotation.x -= step;
				if (openvgalArrowLook.ArrowDown) cam.rotation.x += step;
				var lim = Math.PI / 2 - 0.12;
				cam.rotation.x = Math.max(-lim, Math.min(lim, cam.rotation.x));
			});

            return scene;
        }

		//receives the events to switch galleries
		let galleryManager=async function (evt){
				console.log(evt);

				// Revoke previous blob URLs to free memory (preview mode)
				if (window._previewBlobUrls && window._previewBlobUrls.length > 0) {
					window._previewBlobUrls.forEach(url => URL.revokeObjectURL(url));
					window._previewBlobUrls = [];
				}
				//only in the first run
				if ('first' in evt){
					console.log('First gallery booting');
				} else {
					if (typeof current_gallery !== "undefined" && current_gallery && gallery_artworks && gallery_artworks.length) {
						openvgalSnapshotGalleryArtworkSession(current_gallery);
					}
					//move elements away from scene unless previously cached

					var keepAssets = new BABYLON.KeepAssets();
					keepAssets.cameras.push(scene.cameras[0]);
					// Keep ambient lights (managed by openvgal-lighting.js)
					scene.lights.forEach(function(l) {
						if (l.name === 'hemiLight_up' || l.name === 'hemiLight_down') {
							keepAssets.lights.push(l);
						}
					});


					for (const material in BJS_materials){
						keepAssets.materials.push(BJS_materials[material]);
					}


					if (galleries[current_gallery]==undefined) {
						galleries[current_gallery]=new BABYLON.AssetContainer(scene);
						galleries[current_gallery].moveAllFromScene(keepAssets);
					} else {
						//if cached simply drop them
						//let temp_assetcontainer=new BABYLON.AssetContainer(scene);
						//temp_assetcontainer.moveAllFromScene(keepAssets);
						galleries[current_gallery].removeFromScene();
					}
				}


				//the current gallery is updated with the user choice
				current_gallery=evt.source.name;
				current_gallery=current_gallery.replace(regul_exp_tail,"");
				current_gallery=current_gallery.replace(regul_exp_door, "");
				window.current_gallery = current_gallery;

				//hide info box
				if (typeof hideInfoBox === 'function') hideInfoBox();
				openvgalResetOmegaFramingState();
				manual_navigation_idx = null;

				//the new gallery assets are loaded unless they are already in memory
				if (galleries[current_gallery]==undefined){
					//check if it is template glb or not
					glb_file=config_file_content[current_gallery]["resource"];
					if (doesFileExist(glb_location + glb_file)){
						//full glb
						console.log("loading full glb for gallery " + current_gallery);
						let temp_assetcontainer=await loadAsset(glb_file, scene);
						temp_assetcontainer.addAllToScene();
						setupRoomLighting(scene, config_file_content);
						var nmesh = scene.meshes.length;
						var nden = Math.max(1, nmesh - 1);
						for (var fidx = 0; fidx < nmesh; fidx++) {
							var fmesh = scene.meshes[fidx];
							if (fmesh.material != null && (fmesh.material.name.indexOf("BJS_") >= 0 || fmesh.material.name.indexOf("MAT_") >= 0 || fmesh.material.name.indexOf("rBJS_") >= 0)) {
								let fname = fmesh.material.name;
								var fkey = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(fname) : fname;
								if (BJS_materials[fkey] == undefined) {
									await ensureNodeMaterialForMesh(scene, fname);
									console.log("material " + fkey + " loaded (full glb)");
								}
								fmesh.material = BJS_materials[fkey];
							}
							var fpct = Math.round((fidx / nden) * 100);
							document.getElementById("percentLoaded_materials").textContent = fpct + "%";
							document.getElementById("loadingBar_materials").style.width = fpct + "%";
						}
			// Adjust Atrium wall height to the target 3.35 units
			// The base wall mesh is typically named with "wall"; we scale its Y axis directly.
			scene.meshes.forEach(function(m) {
				if (m.name && m.name.toLowerCase().includes("wall")) {
					// Set absolute height; assuming original mesh height is 1 unit.
					m.scaling.y = 3.35;
				}
			});
			openvgalDecoupleGalleryWallMaterials(scene, current_gallery);
						openvgalDecoupleArtFrameMaterials(scene);
						freezeGalleryMaterials();
						if (typeof window.applyOpenVgalHallWallTint === 'function') {
							window.applyOpenVgalHallWallTint(scene, current_gallery);
						}
					} else {
                        glb_file=config_file_content[current_gallery]["template"];
                        //template – ensure the file exists before attempting to load
                        var templateUrl = glb_location + glb_file;
                        if (doesFileExist(templateUrl)) {
                            console.log("Loading template glb for gallery " + current_gallery);
                            let temp_assetcontainer=await loadAsset(glb_file, scene);
                            temp_assetcontainer.addAllToScene();
                        } else {
                            console.warn(`openvgal: template GLB '${glb_file}' not found for gallery '${current_gallery}'. Skipping template load.`);
                        }

							// check BJS materials
							const n_meshes=scene.meshes.length-1;
							for (var i in scene.meshes) {

								if ((scene.meshes[i].material != null) && (scene.meshes[i].material.name.indexOf("BJS_") >= 0 || scene.meshes[i].material.name.indexOf("MAT_") >= 0 || scene.meshes[i].material.name.indexOf("rBJS_") >= 0)){
									let name=scene.meshes[i].material.name;
									var nkey = typeof openvgalResolveMaterialKey === "function" ? openvgalResolveMaterialKey(name) : name;
									if (BJS_materials[nkey]== undefined){
										await ensureNodeMaterialForMesh(scene, name);
										console.log("material " + nkey + " loaded");
									}
								}
								percentLoaded_materials=Math.round((i/n_meshes)*100);
								document.getElementById("percentLoaded_materials").textContent = `${percentLoaded_materials}%`;
								document.getElementById("loadingBar_materials").style.width =`${percentLoaded_materials}%`;

							}

							if (BJS_materials[frame_material]==undefined){
								await ensureNodeMaterialForMesh(scene, typeof frame_material === "string" && frame_material.indexOf("MAT_") === 0 ? frame_material : "BJS_white");
								console.log("material " + frame_material + " loaded");
							}
							if (BJS_materials["MAT_Universal_Door_Text_Embossed"]==undefined){
								await ensureNodeMaterialForMesh(scene, "BJS_black_metal");
								console.log("material MAT_Universal_Door_Text_Embossed loaded");
							}
							if (BJS_materials["MAT_Universal_Door_Text_Embossed"]) {
								BJS_materials["BJS_black_metal"] = BJS_materials["MAT_Universal_Door_Text_Embossed"];
							}
							// Room lighting setup first — rect lights must exist before materials are assigned to meshes
							setupRoomLighting(scene, config_file_content);
							populate_template(config_file_content, current_gallery, scene);
							console.log("template populated");
							openvgalDecoupleGalleryWallMaterials(scene, current_gallery);
							openvgalDecoupleArtFrameMaterials(scene);
							freezeGalleryMaterials();
							if (typeof window.applyOpenVgalHallWallTint === 'function') {
								window.applyOpenVgalHallWallTint(scene, current_gallery);
							}
					}



				} else {
					galleries[current_gallery]._wasAddedToScene=false;
					galleries[current_gallery].addAllToScene();
					setupRoomLighting(scene, config_file_content);
					openvgalDecoupleGalleryWallMaterials(scene, current_gallery);
					openvgalDecoupleArtFrameMaterials(scene);
					freezeGalleryMaterials();
					if (typeof window.applyOpenVgalHallWallTint === 'function') {
						window.applyOpenVgalHallWallTint(scene, current_gallery);
					}

					// Sync plaque visibility with toggle after restoring cached room
					var _pt = document.getElementById('plaquesToggle');
					if (_pt) {
						var _on = _pt.checked;
						var _pm = scene.getMeshByName('plaques');
						if (_pm) _pm.isVisible = _on;
						for (var _qi = 0; _qi < scene.meshes.length; _qi++) {
							var _qm = scene.meshes[_qi];
							if (_qm.name.indexOf('lbl_plaque_') === 0) _qm.isVisible = _on;
						}
					}
				}



				//reset camera position
				scene.cameras[0].position=new BABYLON.Vector3(0, 1.5, -8);

				//locate doors and artwork to setup the action manager
				gallery_doors=[];
				gallery_artworks=[];
				scene.meshes.map((mesh) => {
					mesh.checkCollisions = true;
					if (regul_exp_door.test(mesh.name)){
						gallery_doors.push(mesh.name);
					} else if (regul_exp_artworks.test(mesh.name) && !mesh.name.startsWith('Occupancy_') && !mesh.name.startsWith('F_') && mesh.name !== 'door_title')
						gallery_artworks.push(mesh.name);
					});

				// Match scene pick order to JSON image order (same naming as populate_template: key + "_" + (index+3))
				(function alignGalleryArtworksOrder() {
					var gallery = config_file_content[current_gallery];
					if (!gallery) return;
					var dictItems = Object.keys(gallery).filter(function (key) { return gallery[key]["resource_type"] === "image"; });
					var ordered = [];
					for (var ji = 0; ji < dictItems.length; ji++) {
						var expectedName = dictItems[ji] + "_" + (ji + 3);
						if (gallery_artworks.indexOf(expectedName) !== -1) ordered.push(expectedName);
					}
					for (var ai = 0; ai < gallery_artworks.length; ai++) {
						if (ordered.indexOf(gallery_artworks[ai]) === -1) ordered.push(gallery_artworks[ai]);
					}
					gallery_artworks = ordered;
				})();

				for (const door of gallery_doors){
					console.log('action manager de '+ door);

					scene.getMeshByName(door).actionManager = new BABYLON.ActionManager();
					scene.getMeshByName(door).actionManager.registerAction(new BABYLON.ExecuteCodeAction(
									BABYLON.ActionManager.OnPickTrigger, galleryManager	));
				}



				let indice=0;
				for (const artwork of gallery_artworks){
					var artMesh = scene.getMeshByName(artwork);
					if (!artMesh) { indice++; continue; }
					var artRoot = scene.getNodeByName("artgrp_" + artwork);
					var sessionArt = openvgalGetSessionArtworkEntryMerged(current_gallery, artwork);
					if (artRoot && artRoot.getClassName && artRoot.getClassName() === "TransformNode") {
						artRoot.metadata = artRoot.metadata || {};
						if (sessionArt && sessionArt.initialPosition) {
							artRoot.metadata.openvgalInitialPosition = new BABYLON.Vector3(
								sessionArt.initialPosition.x, sessionArt.initialPosition.y, sessionArt.initialPosition.z);
						}
						if (!artRoot.metadata.openvgalArtworkBaseScaling) {
							artRoot.metadata.openvgalArtworkBaseScaling = artRoot.scaling.clone();
						}
						if (sessionArt) {
							if (sessionArt.resizeFactor != null && sessionArt.resizeFactor > 0) {
								artRoot.metadata.openvgalResizeFactor = sessionArt.resizeFactor;
							}
							if (sessionArt.nudgeAlong != null) artRoot.metadata.openvgalNudgeAlong = sessionArt.nudgeAlong;
							if (sessionArt.nudgeUp != null) artRoot.metadata.openvgalNudgeUp = sessionArt.nudgeUp;
						}
						if (artRoot.metadata.openvgalResizeFactor == null || artRoot.metadata.openvgalResizeFactor <= 0) {
							artRoot.metadata.openvgalResizeFactor = 1;
						}
						var br = artRoot.metadata.openvgalArtworkBaseScaling;
						var rf = artRoot.metadata.openvgalResizeFactor;
						artRoot.scaling.x = br.x * rf;
						artRoot.scaling.y = br.y * rf;
						artRoot.scaling.z = br.z * rf;
						if (artRoot.metadata.openvgalInitialPosition == null) {
							artRoot.metadata.openvgalInitialPosition = artRoot.position.clone();
						}
						if (artRoot.metadata.openvgalNudgeAlong == null) artRoot.metadata.openvgalNudgeAlong = 0;
						if (artRoot.metadata.openvgalNudgeUp == null) artRoot.metadata.openvgalNudgeUp = 0;
						openvgalSyncArtworkPositionFromNudge(artRoot);
						if (artMesh.refreshBoundingInfo) artMesh.refreshBoundingInfo(true);
						if (sessionArt && sessionArt.hidden) {
							artRoot.metadata.openvgalArtworkHidden = true;
							artRoot.setEnabled(false);
						} else {
							artRoot.metadata.openvgalArtworkHidden = false;
							artRoot.setEnabled(true);
						}
					} else {
						artMesh.metadata = artMesh.metadata || {};
						if (!artMesh.metadata.openvgalArtworkBaseScaling) {
							artMesh.metadata.openvgalArtworkBaseScaling = artMesh.scaling.clone();
						}
						if (artMesh.metadata.openvgalResizeFactor == null || artMesh.metadata.openvgalResizeFactor <= 0) {
							artMesh.metadata.openvgalResizeFactor = 1;
						}
						var baseSc = artMesh.metadata.openvgalArtworkBaseScaling;
						var rf2 = artMesh.metadata.openvgalResizeFactor;
						artMesh.scaling.x = baseSc.x * rf2;
						artMesh.scaling.y = baseSc.y * rf2;
						artMesh.scaling.z = baseSc.z;
					}
					artMesh.actionManager = new BABYLON.ActionManager();
					artMesh.actionManager.registerAction(
						new BABYLON.ExecuteCodeAction(
							{ trigger: BABYLON.ActionManager.OnPickTrigger },
							CB_artwork_picked(indice)
						));
					indice++;
				}

		}

		// MAIN CODE /////////////////////////////////////
		//read font
		let fontfile=await fetch("https://assets.babylonjs.com/fonts/Droid Sans_Regular.json");
		fontContent=await fontfile.json();

		//read json files - check for preview mode first
		const previewParam = new URLSearchParams(window.location.search).get('preview');
		if (previewParam === 'iframe' && window.parent && window.parent.openvgal_config) {
			// Iframe preview mode - access parent's blob URLs directly
			config_file_content = window.parent.openvgal_config;
			const blobUrls = window.parent.openvgal_blobUrls || {};
			console.log('Preview mode: loaded', Object.keys(blobUrls).length, 'images from parent');

			window.resolveImageUrl = function(resourcePath) {
				if (blobUrls[resourcePath]) {
					return blobUrls[resourcePath];
				}
				console.warn('Preview: no blob URL for', resourcePath);
				return hallspics_prefix + resourcePath;
			};
		} else {
			let response = await fetch (config_file_name);
			config_file_content = await response.json();
		}

		openvgalLoadSessionFromStorage();
		(function openvgalReindexAllLoadedSessionStores() {
			var all = window.openvgalSessionArtworkByGallery;
			for (var gk in all) {
				if (!Object.prototype.hasOwnProperty.call(all, gk)) continue;
				if (config_file_content && config_file_content[gk]) openvgalReindexGallerySessionKeys(gk);
			}
			openvgalSerializeSessionToStorage();
		})();

		window.engine = await asyncEngineCreation();
		if (!engine) throw 'engine should not be null.';
		function openvgalResizeEngineToCanvas() {
			try {
				engine.resize();
			} catch (e) {}
			if (typeof window.openVgalRefreshWallHighlightCamera === "function" && typeof scene !== "undefined" && scene) {
				try {
					window.openVgalRefreshWallHighlightCamera(scene);
				} catch (eWallCam) {}
			}
		}
		window.addEventListener("resize", openvgalResizeEngineToCanvas);
		document.addEventListener("fullscreenchange", function () {
			setTimeout(openvgalResizeEngineToCanvas, 0);
		});
		startRenderLoop(engine, canvas);

		//crete the scene
		window.current_gallery="root"
		scene=createScene();
		setTimeout(openvgalResizeEngineToCanvas, 0);
	// Ensure Atrium base wall height is set to 3.35 units for both full and placeholder GLBs
	// This runs after the scene is created but before any gallery is loaded.
	scene.meshes.forEach(function(m) {
		if (m.name && m.name.toLowerCase().includes('wall')) {
			// Assume original wall height is 1 unit; set absolute scaling.
			m.scaling.y = 3.35;
		}
	});
		const framesPerSecond = 60;
		const gravity = -9.81;
		scene.gravity = new BABYLON.Vector3(0, gravity / framesPerSecond, 0);
		scene.collisionsEnabled = true;



		//trigger a dummy event to render the first gallery
		const urlParams = new URLSearchParams(window.location.search);
		const directGallery = urlParams.get('gallery');

		// Validate gallery exists, fallback to root if not
		if (directGallery && !config_file_content[directGallery]) {
			console.warn(`Gallery "${directGallery}" not found, loading root`);
			window.current_gallery = "root";
		} else {
			window.current_gallery = directGallery || "root";
		}

		// Create synthetic event
		let evt = {source: {name: `d_${window.current_gallery}_1`}};
		evt.first = 1;
		await galleryManager(evt);

	}

	initFunction().then(() => {sceneToRender = scene });

	/** Uniform scale for the selected artwork group (picture + frame + shadow) when present; else picture only. */
	window.openvgalApplyArtworkResize = function (factor) {
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (typeof gallery_artworks === "undefined" || !gallery_artworks || !gallery_artworks.length) return;
		if (typeof scene === "undefined" || !scene) return;
		var name = gallery_artworks[manual_navigation_idx];
		if (!name) return;
		if (factor == null || factor <= 0) factor = 1;
		var artRoot = scene.getNodeByName("artgrp_" + name);
		if (artRoot && artRoot.getClassName && artRoot.getClassName() === "TransformNode") {
			artRoot.metadata = artRoot.metadata || {};
			if (!artRoot.metadata.openvgalArtworkBaseScaling) {
				artRoot.metadata.openvgalArtworkBaseScaling = artRoot.scaling.clone();
			}
			artRoot.metadata.openvgalResizeFactor = factor;
			var b = artRoot.metadata.openvgalArtworkBaseScaling;
			artRoot.scaling.x = b.x * factor;
			artRoot.scaling.y = b.y * factor;
			artRoot.scaling.z = b.z * factor;
			var picPick = scene.getMeshByName(name);
			if (picPick && picPick.refreshBoundingInfo) picPick.refreshBoundingInfo(true);
			openvgalPersistSelectedArtworkSessionEdits();
			return;
		}
		var mesh = scene.getMeshByName(name);
		if (!mesh) return;
		mesh.metadata = mesh.metadata || {};
		if (!mesh.metadata.openvgalArtworkBaseScaling) {
			mesh.metadata.openvgalArtworkBaseScaling = mesh.scaling.clone();
		}
		mesh.metadata.openvgalResizeFactor = factor;
		var baseSc = mesh.metadata.openvgalArtworkBaseScaling;
		mesh.scaling.x = baseSc.x * factor;
		mesh.scaling.y = baseSc.y * factor;
		mesh.scaling.z = baseSc.z;
		if (mesh.refreshBoundingInfo) mesh.refreshBoundingInfo(true);
		openvgalPersistSelectedArtworkSessionEdits();
	};

	/** Nudge selected artwork along wall (m) and vertically on wall (m). Sliders use cm in overlay. */
	window.openvgalApplyArtworkNudgeMeters = function (alongMeters, upMeters) {
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (typeof gallery_artworks === "undefined" || !gallery_artworks || !gallery_artworks.length) return;
		if (typeof scene === "undefined" || !scene) return;
		var name = gallery_artworks[manual_navigation_idx];
		if (!name) return;
		var artRoot = scene.getNodeByName("artgrp_" + name);
		if (!artRoot || !artRoot.metadata || !artRoot.getClassName || artRoot.getClassName() !== "TransformNode") return;
		if (artRoot.metadata.openvgalInitialPosition == null) {
			artRoot.metadata.openvgalInitialPosition = artRoot.position.clone();
		}
		if (alongMeters == null || !isFinite(alongMeters)) alongMeters = 0;
		if (upMeters == null || !isFinite(upMeters)) upMeters = 0;
		artRoot.metadata.openvgalNudgeAlong = alongMeters;
		artRoot.metadata.openvgalNudgeUp = upMeters;
		openvgalSyncArtworkPositionFromNudge(artRoot);
		var picN = scene.getMeshByName(name);
		if (picN && picN.refreshBoundingInfo) picN.refreshBoundingInfo(true);
		openvgalPersistSelectedArtworkSessionEdits();
	};

	var OPENVGAL_NUDGE_CM_MAX = 10289;
	window.openvgalApplyArtworkNudgeCm = function (alongCm, upCm) {
		var ac = Number(alongCm) || 0;
		var uc = Number(upCm) || 0;
		ac = Math.max(-OPENVGAL_NUDGE_CM_MAX, Math.min(OPENVGAL_NUDGE_CM_MAX, ac));
		uc = Math.max(-OPENVGAL_NUDGE_CM_MAX, Math.min(OPENVGAL_NUDGE_CM_MAX, uc));
		window.openvgalApplyArtworkNudgeMeters(ac / 100, uc / 100);
	};

	/** Hide or show the selected artwork group on the wall (session + localStorage). */
	window.openvgalToggleSelectedArtworkHidden = function () {
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (typeof gallery_artworks === "undefined" || !gallery_artworks || !gallery_artworks.length) return;
		if (typeof scene === "undefined" || !scene) return;
		var name = gallery_artworks[manual_navigation_idx];
		if (!name) return;
		var artRoot = scene.getNodeByName("artgrp_" + name);
		if (!artRoot || !artRoot.metadata || !artRoot.setEnabled || !artRoot.getClassName || artRoot.getClassName() !== "TransformNode") return;
		var nextHidden = !artRoot.metadata.openvgalArtworkHidden;
		artRoot.metadata.openvgalArtworkHidden = nextHidden;
		artRoot.setEnabled(!nextHidden);
		openvgalPersistSelectedArtworkSessionEdits();
	};

	/**
	 * Replace texture on selected artwork; keep picture height (local Y), adjust width for new aspect;
	 * resize frame (and shadow) to match. Session-only unless you export JSON.
	 */
	window.openvgalReplaceSelectedArtworkImageFromFile = function (file) {
		if (!file || !file.type || file.type.indexOf("image") !== 0) return;
		if (typeof manual_navigation_idx !== "number" || manual_navigation_idx < 0) return;
		if (typeof gallery_artworks === "undefined" || !gallery_artworks || !gallery_artworks.length) return;
		if (typeof scene === "undefined" || !scene) return;
		var name = gallery_artworks[manual_navigation_idx];
		if (!name) return;
		var pic = scene.getMeshByName(name);
		var artRoot = scene.getNodeByName("artgrp_" + name);
		if (!pic || !pic.material) return;

		var url = URL.createObjectURL(file);
		var img = new Image();
		img.onload = function () {
			var nw = img.naturalWidth;
			var nh = img.naturalHeight;
			if (nw < 1 || nh < 1) {
				URL.revokeObjectURL(url);
				return;
			}
			if (artRoot && artRoot.metadata) {
				artRoot.metadata.openvgalArtworkHidden = false;
				if (artRoot.setEnabled) artRoot.setEnabled(true);
			}
			var aspect = nw / nh;
			var newTex = new BABYLON.Texture(url, scene, false, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
			newTex.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE;
			newTex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;

			var mat = pic.material;
			if (mat && typeof mat.unfreeze === "function") mat.unfreeze();
			var oldTex = mat.diffuseTexture;
			if (oldTex && oldTex.dispose) {
				try { oldTex.dispose(); } catch (e) {}
			}
			mat.diffuseTexture = newTex;
			mat.emissiveTexture = newTex;
			if (typeof mat.markAsDirty === "function") mat.markAsDirty(true);

			if (artRoot && artRoot.metadata && artRoot.metadata.openvgalBasePlaneW != null && artRoot.metadata.openvgalBasePlaneH != null) {
				var baseW = artRoot.metadata.openvgalBasePlaneW;
				var baseH = artRoot.metadata.openvgalBasePlaneH;
				var frameMargin = artRoot.metadata.openvgalFrameMargin != null ? artRoot.metadata.openvgalFrameMargin : margin;
				var sep = artRoot.metadata.openvgalItemSeparation != null ? artRoot.metadata.openvgalItemSeparation : item_separation;
				if (typeof frameMargin !== "number") frameMargin = 0.2;
				if (typeof sep !== "number") sep = 0.05;

				var oldSx = pic.scaling.x;
				var sy = pic.scaling.y;
				var sxNew = sy * aspect * (baseH / baseW);
				pic.scaling.x = sxNew;
				pic.scaling.y = sy;

				var frame = scene.getMeshByName("frame_" + name);
				if (frame) {
					frame.scaling.x = baseW * sxNew + frameMargin;
					frame.scaling.y = baseH * sy + frameMargin;
					frame.scaling.z = sep;
				}

				var sh = scene.getMeshByName("artshadow_" + name);
				if (sh && oldSx > 1e-6) {
					sh.scaling.x *= sxNew / oldSx;
				}

				if (pic.refreshBoundingInfo) pic.refreshBoundingInfo(true);

				if (artRoot.metadata.openvgalReplaceImageUrl) {
					try { URL.revokeObjectURL(artRoot.metadata.openvgalReplaceImageUrl); } catch (e2) {}
				}
				artRoot.metadata.openvgalReplaceImageUrl = url;
				openvgalPersistSelectedArtworkSessionEdits();
			} else {
				if (pic.metadata && pic.metadata.openvgalReplaceImageUrl) {
					try { URL.revokeObjectURL(pic.metadata.openvgalReplaceImageUrl); } catch (e3) {}
				}
				if (!pic.metadata) pic.metadata = {};
				pic.metadata.openvgalReplaceImageUrl = url;
			}
		};
		img.onerror = function () {
			URL.revokeObjectURL(url);
		};
		img.src = url;
	};
