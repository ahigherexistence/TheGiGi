	// user custom variables that you need to modify
	const openvgal_location=window.openvgal_location; //empty string if at the root folder

	// CDN for templates and materials
	// Override: set window.openvgal_cdn_base = '' before loading this script to use local files instead
	const is_preview = window.openvgal_preview_mode || false;
	const cdn_base = (window.openvgal_cdn_base !== undefined) ? window.openvgal_cdn_base : 'https://cdn.openvgal.com';

	// CDN paths for templates/materials; falls back to local paths if cdn_base is empty
	const glb_location = cdn_base ? cdn_base + '/templates/' : openvgal_location + '/templates/';
	const materials_folder = cdn_base ? cdn_base + '/materials' : openvgal_location + '/materials';

	console.log(cdn_base ? 'CDN: ' + cdn_base : 'CDN disabled, using local paths');

	// Config file and images always relative to openvgal_location (or blob URLs in preview)
	const config_file_name=openvgal_location + '/building_v2.json';
	const hallspics_prefix= openvgal_location + ''; //empty string if pics at the root folder
	window.resolveImageUrl = function(path) { return hallspics_prefix + path; };


	//program constants
	const regul_exp_door=/^d_/;
	const regul_exp_tail= /_[0-9]*$/;
	//const regul_exp_artworks=/^(?!d_).*_\d{1,3}$/;
	const regul_exp_artworks=/_\d{1,3}$/;
	/** Canonical NodeMaterial id (JSON: MAT_Gallery_Frames_Base.json). Legacy GLB names resolve via openvgalResolveMaterialKey. */
	const frame_material = "MAT_Gallery_Frames_Base";

	/** GLB / legacy material name → canonical MAT_* key (JSON basename without path). */
	window.OPENVGAL_MATERIAL_LEGACY_TO_CANON = {
		BJS_glow_masked: "MAT_Hall_Counter_Overlay",
		rBJS_glow_masked: "MAT_Hall_Counter_Overlay",
		BJS_black_metal: "MAT_Universal_Door_Text_Embossed",
		rBJS_black_metal: "MAT_Universal_Door_Text_Embossed",
		BJS_PBRcream: "MAT_Hall_Walls_Ceiling",
		rBJS_PBRcream: "MAT_Hall_Walls_Ceiling",
		BJS_PBRmetallicBrown: "MAT_Hall_Trim_DoorFrames",
		rBJS_PBRmetallicBrown: "MAT_Hall_Trim_DoorFrames",
		BJS_rough_cream: "MAT_Hall_Floor",
		rBJS_rough_cream: "MAT_Hall_Floor",
		BJS_glow: "MAT_Gallery_Ceiling_Lights",
		rBJS_glow: "MAT_Gallery_Ceiling_Lights",
		BJS_PBRmidgrey: "MAT_Gallery_Floor_Ceiling",
		rBJS_PBRmidgrey: "MAT_Gallery_Floor_Ceiling",
		BJS_PBRwhite: "MAT_Gallery_Walls_Base",
		rBJS_PBRwhite: "MAT_Gallery_Walls_Base",
		BJS_white: "MAT_Gallery_Frames_Base",
		rBJS_white: "MAT_Gallery_Frames_Base"
	};

	window.openvgalResolveMaterialKey = function (rawName) {
		if (!rawName || typeof rawName !== "string") return rawName;
		if (window.OPENVGAL_MATERIAL_LEGACY_TO_CANON[rawName]) {
			return window.OPENVGAL_MATERIAL_LEGACY_TO_CANON[rawName];
		}
		return rawName;
	};

	// Older Babylon builds may lack Scene.getNodeByName (used for artwork TransformNodes).
	(function () {
		if (typeof BABYLON === "undefined" || !BABYLON.Scene || !BABYLON.Scene.prototype) return;
		if (typeof BABYLON.Scene.prototype.getNodeByName === "function") return;
		BABYLON.Scene.prototype.getNodeByName = function (name) {
			var m = this.getMeshByName(name);
			if (m) return m;
			var tn = this.transformNodes;
			if (tn) {
				for (var i = 0; i < tn.length; i++) {
					if (tn[i].name === name) return tn[i];
				}
			}
			return null;
		};
	})();
